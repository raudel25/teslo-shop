import { describe, expect, it, vi } from "vitest";
import prisma from "@/lib/prisma";
import { POST as paypalWebhook } from "@/app/api/webhooks/paypal/route";
import { refundPayPalOrder } from "@/actions/payments/paypal";
import {
  createProduct,
  createUser,
  insertOrder,
  loginAs,
  stockOf,
} from "./helpers";
import { CAPTURE_ID, PAYPAL_ID, calls, mockPayPal } from "./paypal-mock";

// Lines total 40.00, plus 15% tax = 46.00. The units are already taken from
// stock (M: 3 left of 5), as the checkout would.
const setup = async (data: Parameters<typeof insertOrder>[2] = {}) => {
  const product = await createProduct({ stock: { M: 3 } });
  const order = await insertOrder(
    (await createUser()).id,
    [{ productId: product.id, price: 20, quantity: 2 }],
    { transactionId: PAYPAL_ID, ...data }
  );
  return { product, order };
};

const paidOrder = () =>
  setup({ paidAt: new Date() }).then(async (s) => {
    await prisma.order.update({
      where: { id: s.order.id },
      data: { paypalCaptureId: CAPTURE_ID },
    });
    return s;
  });

const orderOf = (id: string) =>
  prisma.order.findUniqueOrThrow({
    where: { id },
    include: { events: { orderBy: { createdAt: "asc" } } },
  });

const captureCompleted = (
  orderId: string,
  { value = "46.00", id = "WH-1" } = {}
) => ({
  id,
  event_type: "PAYMENT.CAPTURE.COMPLETED",
  resource: {
    id: CAPTURE_ID,
    status: "COMPLETED",
    invoice_id: orderId,
    amount: { currency_code: "USD", value },
    supplementary_data: { related_ids: { order_id: PAYPAL_ID } },
  },
});

const captureRefunded = (id = "WH-2") => ({
  id,
  event_type: "PAYMENT.CAPTURE.REFUNDED",
  resource: {
    id: "REFUND-1",
    status: "COMPLETED",
    links: [
      {
        rel: "up",
        href: `https://api-m.sandbox.paypal.com/v2/payments/captures/${CAPTURE_ID}`,
      },
    ],
  },
});

const send = (event: object) =>
  paypalWebhook(
    new Request("http://localhost/api/webhooks/paypal", {
      method: "POST",
      headers: { "paypal-transmission-id": "t-1" },
      body: JSON.stringify(event),
    })
  );

// PayPal accepts the signature unless told otherwise.
const mockSignedPayPal = (options: Parameters<typeof mockPayPal>[0] = {}) => {
  vi.stubEnv("PAYPAL_WEBHOOK_ID", "WEBHOOK-1");
  return mockPayPal({
    verify: () => ({ verification_status: "SUCCESS" }),
    refund: () => ({ id: "REFUND-1", status: "COMPLETED" }),
    ...options,
  });
};

describe("refundPayPalOrder", () => {
  it("refunds a paid order through PayPal and restocks it", async () => {
    const { product, order } = await paidOrder();
    loginAs(await createUser("admin"));
    const fetchMock = mockSignedPayPal();

    expect(await refundPayPalOrder(order.id)).toEqual({ ok: true });

    expect(calls(fetchMock, `/captures/${CAPTURE_ID}/refund`)).toHaveLength(1);
    const refunded = await orderOf(order.id);
    expect(refunded.status).toBe("refunded");
    expect(refunded.events.at(-1)?.note).toBe("refunded_by_store");
    expect(await stockOf(product.id, "M")).toBe(5);
  });

  it("keeps the order paid when PayPal can't refund", async () => {
    const { product, order } = await paidOrder();
    loginAs(await createUser("admin"));
    mockSignedPayPal({ status: 500 });

    expect((await refundPayPalOrder(order.id)).ok).toBe(false);
    expect((await orderOf(order.id)).status).toBe("paid");
    expect(await stockOf(product.id, "M")).toBe(3);
  });

  it("doesn't refund unpaid or shipped orders", async () => {
    const pending = (await setup()).order;
    const shipped = (await paidOrder()).order;
    await prisma.order.update({
      where: { id: shipped.id },
      data: { status: "shipped" },
    });
    loginAs(await createUser("admin"));
    const fetchMock = mockSignedPayPal();

    expect((await refundPayPalOrder(pending.id)).ok).toBe(false);
    expect((await refundPayPalOrder(shipped.id)).ok).toBe(false);
    expect(calls(fetchMock, "/refund")).toHaveLength(0);
  });

  it("is only for admins", async () => {
    const { order } = await paidOrder();
    loginAs(await createUser());
    const fetchMock = mockSignedPayPal();

    expect(await refundPayPalOrder(order.id)).toEqual({
      ok: false,
      message: "Unauthorized",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("PayPal webhook", () => {
  it("rejects events whose signature PayPal doesn't verify", async () => {
    const { order } = await setup();
    mockSignedPayPal({ verify: () => ({ verification_status: "FAILURE" }) });

    expect((await send(captureCompleted(order.id))).status).toBe(401);
    expect((await orderOf(order.id)).status).toBe("pending");
  });

  it("rejects every event when no webhook id is configured", async () => {
    const { order } = await setup();
    const fetchMock = mockPayPal();

    expect((await send(captureCompleted(order.id))).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("marks an order as paid when its capture completes", async () => {
    const { order } = await setup();
    mockSignedPayPal();

    expect((await send(captureCompleted(order.id))).status).toBe(200);

    const paid = await orderOf(order.id);
    expect(paid.status).toBe("paid");
    expect(paid.paypalCaptureId).toBe(CAPTURE_ID);
  });

  it("handles a retried event only once", async () => {
    const { order } = await setup();
    mockSignedPayPal();

    await send(captureCompleted(order.id));
    const retry = await send(captureCompleted(order.id));

    expect(await retry.json()).toEqual({ duplicate: true });
    expect((await orderOf(order.id)).events.map((e) => e.status)).toEqual([
      "paid",
    ]);
  });

  it("ignores a capture that doesn't match the order", async () => {
    const { order } = await setup();
    mockSignedPayPal();
    vi.spyOn(console, "error").mockImplementation(() => {});

    await send(captureCompleted(order.id, { value: "1.00" }));

    expect((await orderOf(order.id)).status).toBe("pending");
  });

  it("refunds a payment that arrives after the order was cancelled", async () => {
    const { product, order } = await setup({ status: "cancelled" });
    const fetchMock = mockSignedPayPal();

    expect((await send(captureCompleted(order.id))).status).toBe(200);

    expect(calls(fetchMock, `/captures/${CAPTURE_ID}/refund`)).toHaveLength(1);
    const cancelled = await orderOf(order.id);
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.events.at(-1)?.note).toBe("late_payment_refunded");
    // Its units were already restocked when it was cancelled.
    expect(await stockOf(product.id, "M")).toBe(3);
  });

  it("asks PayPal to retry when a refund fails", async () => {
    const { order } = await setup({ status: "cancelled" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockSignedPayPal({ refund: () => ({ status: "FAILED" }) });

    expect((await send(captureCompleted(order.id))).status).toBe(500);

    // The retry is handled again, not ignored as a duplicate.
    const fetchMock = mockSignedPayPal();
    expect((await send(captureCompleted(order.id))).status).toBe(200);
    expect(calls(fetchMock, "/refund")).toHaveLength(1);
  });

  it("records refunds made in PayPal and restocks the order", async () => {
    const { product, order } = await paidOrder();
    mockSignedPayPal();

    expect((await send(captureRefunded())).status).toBe(200);

    const refunded = await orderOf(order.id);
    expect(refunded.status).toBe("refunded");
    expect(refunded.events.at(-1)?.note).toBe("refunded_in_paypal");
    expect(await stockOf(product.id, "M")).toBe(5);
  });

  it("doesn't restock twice when the store's own refund is notified", async () => {
    const { product, order } = await paidOrder();
    loginAs(await createUser("admin"));
    mockSignedPayPal();

    await refundPayPalOrder(order.id);
    await send(captureRefunded());

    expect(await stockOf(product.id, "M")).toBe(5);
  });

  it("acknowledges events it doesn't handle", async () => {
    mockSignedPayPal();

    const res = await send({ id: "WH-9", event_type: "CHECKOUT.ORDER.APPROVED", resource: {} });

    expect(res.status).toBe(200);
  });

  it("rejects a body that isn't JSON", async () => {
    const res = await paypalWebhook(
      new Request("http://localhost/api/webhooks/paypal", {
        method: "POST",
        body: "not json",
      })
    );

    expect(res.status).toBe(400);
  });
});
