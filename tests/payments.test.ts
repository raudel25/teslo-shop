import { describe, expect, it, vi } from "vitest";
import prisma from "@/lib/prisma";
import {
  capturePayPalOrder,
  createPayPalOrder,
} from "@/actions/payments/paypal";
import { expireReservations } from "@/lib/reservations";
import { createProduct, createUser, insertOrder, loginAs } from "./helpers";
import {
  CAPTURE_ID,
  PAYPAL_ID,
  calls,
  capturedOrder,
  mockPayPal,
} from "./paypal-mock";

// Lines total 40.00, plus 15% tax = 46.00
const setup = async (data: Parameters<typeof insertOrder>[2] = {}) => {
  const user = await createUser();
  const product = await createProduct();
  const order = await insertOrder(
    user.id,
    [
      { productId: product.id, price: 10, quantity: 2 },
      { productId: product.id, price: 20, quantity: 1, size: "L" },
    ],
    data
  );
  return { user, order };
};

const orderWithEvents = (id: string) =>
  prisma.order.findUniqueOrThrow({ where: { id }, include: { events: true } });

const anHourAgo = () => new Date(Date.now() - 60 * 60_000);

describe("createPayPalOrder", () => {
  it("creates the PayPal order with the total computed on the server", async () => {
    const { user, order } = await setup();
    loginAs(user);
    const fetchMock = mockPayPal();

    const res = await createPayPalOrder(order.id);

    expect(res).toEqual({ ok: true, value: PAYPAL_ID });
    const [, init] = calls(fetchMock, process.env.PAYPAL_ORDERS_URL!)[0];
    expect(JSON.parse(init!.body as string).purchase_units[0]).toEqual({
      invoice_id: order.id,
      amount: { value: "46.00", currency_code: "USD" },
    });
    expect((await orderWithEvents(order.id)).transactionId).toBe(PAYPAL_ID);
  });

  it("rejects another user's order without calling PayPal", async () => {
    const { order } = await setup();
    loginAs(await createUser());
    const fetchMock = mockPayPal();

    expect((await createPayPalOrder(order.id)).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an order that is already paid", async () => {
    const { user, order } = await setup({ paidAt: new Date() });
    loginAs(user);
    mockPayPal();

    expect((await createPayPalOrder(order.id)).ok).toBe(false);
  });

  it("rejects an order whose reservation expired", async () => {
    const { user, order } = await setup({ reservedUntil: anHourAgo() });
    loginAs(user);
    const fetchMock = mockPayPal();

    expect((await createPayPalOrder(order.id)).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await orderWithEvents(order.id)).status).toBe("cancelled");
  });

  it("rejects anonymous users", async () => {
    const { order } = await setup();

    expect((await createPayPalOrder(order.id)).ok).toBe(false);
  });
});

describe("capturePayPalOrder", () => {
  it("captures on the server and marks the order as paid", async () => {
    const { user, order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(user);
    const fetchMock = mockPayPal({
      capture: () => capturedOrder({ invoiceId: order.id, value: "46.00" }),
    });

    expect(await capturePayPalOrder(PAYPAL_ID)).toEqual({ ok: true });

    expect(calls(fetchMock, `/${PAYPAL_ID}/capture`)).toHaveLength(1);
    const paid = await orderWithEvents(order.id);
    expect(paid.status).toBe("paid");
    expect(paid.paidAt).not.toBeNull();
    expect(paid.paypalCaptureId).toBe(CAPTURE_ID);
    expect(paid.events.map((e) => e.status)).toEqual(["paid"]);
  });

  it("doesn't charge an order whose reservation expired", async () => {
    const { user, order } = await setup({
      transactionId: PAYPAL_ID,
      reservedUntil: anHourAgo(),
    });
    loginAs(user);
    const fetchMock = mockPayPal();

    const res = await capturePayPalOrder(PAYPAL_ID);

    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/nothing was charged/);
    expect(calls(fetchMock, "/capture")).toHaveLength(0);
    expect((await orderWithEvents(order.id)).status).toBe("cancelled");
  });

  it("holds the reservation while PayPal captures", async () => {
    // The reservation ends in 1 second: without the extension, an expiration
    // run during the capture would cancel and restock the order.
    const { user, order } = await setup({
      transactionId: PAYPAL_ID,
      reservedUntil: new Date(Date.now() + 1000),
    });
    loginAs(user);
    mockPayPal({
      capture: async () => {
        await expireReservations({ now: new Date(Date.now() + 2000) });
        return capturedOrder({ invoiceId: order.id, value: "46.00" });
      },
    });

    expect(await capturePayPalOrder(PAYPAL_ID)).toEqual({ ok: true });
    expect((await orderWithEvents(order.id)).status).toBe("paid");
  });

  it.each([
    ["a different amount", { value: "1.00" }],
    ["a different currency", { value: "46.00", currency: "EUR" }],
    ["a capture that isn't completed", { value: "46.00", status: "PENDING" }],
  ])("rejects %s", async (_, capture) => {
    const { user, order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(user);
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockPayPal({
      capture: () => capturedOrder({ invoiceId: order.id, ...capture }),
    });

    expect((await capturePayPalOrder(PAYPAL_ID)).ok).toBe(false);
    expect((await orderWithEvents(order.id)).status).toBe("pending");
  });

  it("rejects a capture whose invoice_id points to another order", async () => {
    const { user, order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(user);
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockPayPal({
      capture: () => capturedOrder({ invoiceId: "another", value: "46.00" }),
    });

    expect((await capturePayPalOrder(PAYPAL_ID)).ok).toBe(false);
    expect((await orderWithEvents(order.id)).status).toBe("pending");
  });

  it("rejects a transaction that belongs to another user", async () => {
    const { order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(await createUser());
    const fetchMock = mockPayPal();

    expect((await capturePayPalOrder(PAYPAL_ID)).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await orderWithEvents(order.id)).status).toBe("pending");
  });

  it("is idempotent for an order that is already paid", async () => {
    const paidAt = new Date("2024-01-01T00:00:00Z");
    const { user, order } = await setup({ transactionId: PAYPAL_ID, paidAt });
    loginAs(user);
    const fetchMock = mockPayPal();

    expect(await capturePayPalOrder(PAYPAL_ID)).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await orderWithEvents(order.id)).paidAt).toEqual(paidAt);
  });

  it("fails cleanly when PayPal returns an error", async () => {
    const { user, order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(user);
    mockPayPal({ status: 422 });

    expect((await capturePayPalOrder(PAYPAL_ID)).ok).toBe(false);
    expect((await orderWithEvents(order.id)).status).toBe("pending");
  });
});
