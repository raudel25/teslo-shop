import { describe, expect, it, vi } from "vitest";
import prisma from "@/lib/prisma";
import {
  createPayPalOrder,
  paypalCheckPayment,
} from "@/actions/payments/paypal";
import { createProduct, createUser, insertOrder, loginAs } from "./helpers";

const PAYPAL_ID = "PAYPAL-ORDER-1";

interface CaptureOptions {
  invoiceId: string;
  value: string;
  currency?: string;
  status?: string;
}

const paypalOrder = ({
  invoiceId,
  value,
  currency = "USD",
  status = "COMPLETED",
}: CaptureOptions) => ({
  id: PAYPAL_ID,
  status,
  purchase_units: [
    {
      invoice_id: invoiceId,
      amount: { currency_code: currency, value },
      payments: {
        captures: [
          { id: "CAPTURE-1", status, amount: { currency_code: currency, value } },
        ],
      },
    },
  ],
});

// Fakes the three PayPal endpoints the app uses.
const mockPayPal = (order?: object, ordersStatus = 200) => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const json = (body: object, status = 200) =>
      new Response(JSON.stringify(body), { status });

    if (url === process.env.PAYPAL_OAUTH_URL)
      return json({ access_token: "token" });
    if (init?.method === "POST") return json({ id: PAYPAL_ID }, ordersStatus);
    return json(order ?? {}, ordersStatus);
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

// Lines total 40.00, plus 15% tax = 46.00
const setup = async (data: { transactionId?: string; paidAt?: Date } = {}) => {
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

const paidAtOf = async (id: string) =>
  (await prisma.order.findUniqueOrThrow({ where: { id } })).paidAt;

describe("createPayPalOrder", () => {
  it("creates the PayPal order with the total computed on the server", async () => {
    const { user, order } = await setup();
    loginAs(user);
    const fetchMock = mockPayPal();

    const res = await createPayPalOrder(order.id);

    expect(res).toEqual({ ok: true, value: PAYPAL_ID });

    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === process.env.PAYPAL_ORDERS_URL
    )!;
    const unit = JSON.parse(init!.body as string).purchase_units[0];
    expect(unit).toEqual({
      invoice_id: order.id,
      amount: { value: "46.00", currency_code: "USD" },
    });

    const stored = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(stored.transactionId).toBe(PAYPAL_ID);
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

  it("rejects anonymous users", async () => {
    const { order } = await setup();

    expect((await createPayPalOrder(order.id)).ok).toBe(false);
  });
});

describe("paypalCheckPayment", () => {
  it("marks the order as paid when the capture matches it", async () => {
    const { user, order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(user);
    mockPayPal(paypalOrder({ invoiceId: order.id, value: "46.00" }));

    expect(await paypalCheckPayment(PAYPAL_ID)).toEqual({ ok: true });
    expect(await paidAtOf(order.id)).not.toBeNull();
    const paid = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { events: true },
    });
    expect(paid.status).toBe("paid");
    expect(paid.events.map((e) => e.status)).toEqual(["paid"]);
  });

  it.each([
    ["a different amount", { value: "1.00" }],
    ["a different currency", { value: "46.00", currency: "EUR" }],
    ["a capture that isn't completed", { value: "46.00", status: "PENDING" }],
  ])("rejects %s", async (_, capture) => {
    const { user, order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(user);
    mockPayPal(paypalOrder({ invoiceId: order.id, ...capture }));

    expect((await paypalCheckPayment(PAYPAL_ID)).ok).toBe(false);
    expect(await paidAtOf(order.id)).toBeNull();
  });

  it("rejects a capture whose invoice_id points to another order", async () => {
    const { user, order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(user);
    mockPayPal(paypalOrder({ invoiceId: "another-order", value: "46.00" }));

    expect((await paypalCheckPayment(PAYPAL_ID)).ok).toBe(false);
    expect(await paidAtOf(order.id)).toBeNull();
  });

  it("rejects a transaction that belongs to another user", async () => {
    const { order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(await createUser());
    const fetchMock = mockPayPal(
      paypalOrder({ invoiceId: order.id, value: "46.00" })
    );

    expect((await paypalCheckPayment(PAYPAL_ID)).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await paidAtOf(order.id)).toBeNull();
  });

  it("is idempotent for an order that is already paid", async () => {
    const paidAt = new Date("2024-01-01T00:00:00Z");
    const { user, order } = await setup({ transactionId: PAYPAL_ID, paidAt });
    loginAs(user);
    const fetchMock = mockPayPal();

    expect(await paypalCheckPayment(PAYPAL_ID)).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await paidAtOf(order.id)).toEqual(paidAt);
  });

  it("fails cleanly when PayPal returns an error", async () => {
    const { user, order } = await setup({ transactionId: PAYPAL_ID });
    loginAs(user);
    mockPayPal({ name: "RESOURCE_NOT_FOUND" }, 404);

    expect((await paypalCheckPayment(PAYPAL_ID)).ok).toBe(false);
    expect(await paidAtOf(order.id)).toBeNull();
  });
});
