import { describe, expect, it, vi } from "vitest";
import prisma from "@/lib/prisma";
import { createOrder } from "@/actions/order/createOrder";
import { getOrder } from "@/actions/order/getOrder";
import { expireOrder, expireReservations } from "@/lib/reservations";
import { GET as expireOrdersCron } from "@/app/api/cron/expire-orders/route";
import { RESERVATION_MINUTES } from "@/conf/order";
import {
  createProduct,
  createUser,
  deliveryAddress,
  insertOrder,
  loginAs,
  stockOf,
} from "./helpers";

const placeOrder = async (productId: string, quantity = 1) =>
  (
    await createOrder(deliveryAddress, [{ productId, quantity, size: "M" }])
  ).value!;

// Moves the end of a reservation to the past.
const endReservation = (orderId: string) =>
  prisma.order.update({
    where: { id: orderId },
    data: { reservedUntil: new Date(Date.now() - 1000) },
  });

const statusOf = async (id: string) =>
  (await prisma.order.findUniqueOrThrow({ where: { id } })).status;

describe("reservations", () => {
  it("reserves the stock of a new order for a limited time", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 5 } });

    const before = Date.now();
    const order = await placeOrder(product.id, 2);

    const { reservedUntil } = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    const minutes = (reservedUntil!.getTime() - before) / 60_000;
    expect(minutes).toBeCloseTo(RESERVATION_MINUTES, 0);
    expect(await stockOf(product.id, "M")).toBe(3);
  });

  it("cancels and restocks unpaid orders whose reservation ended", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 5 } });
    const expired = await placeOrder(product.id, 2);
    const active = await placeOrder(product.id, 1);
    await endReservation(expired.id);

    expect(await expireReservations()).toBe(1);

    expect(await statusOf(expired.id)).toBe("cancelled");
    expect(await statusOf(active.id)).toBe("pending");
    expect(await stockOf(product.id, "M")).toBe(4);
    const events = await prisma.orderEvent.findMany({
      where: { orderId: expired.id, status: "cancelled" },
    });
    expect(events.map((e) => e.note)).toEqual(["reservation_expired"]);
  });

  it("never expires paid orders", async () => {
    const product = await createProduct();
    const order = await insertOrder(
      (await createUser()).id,
      [{ productId: product.id, price: 10, quantity: 1 }],
      { paidAt: new Date(), reservedUntil: new Date(Date.now() - 1000) }
    );

    expect(await expireReservations()).toBe(0);
    expect(await statusOf(order.id)).toBe("paid");
  });

  it("restocks only once when expirations run at the same time", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 5 } });
    const order = await placeOrder(product.id, 2);
    await endReservation(order.id);

    const counts = await Promise.all([expireReservations(), expireReservations()]);

    expect(counts[0] + counts[1]).toBe(1);
    expect(await stockOf(product.id, "M")).toBe(5);
  });

  it("doesn't expire an order whose reservation was extended after being read", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 5 } });
    const order = await placeOrder(product.id, 2);

    // The expiration read the order while it was expired, and a capture
    // extended its reservation before the update: the order is still valid.
    expect(await expireOrder(order.id)).toBe(false);
    expect(await statusOf(order.id)).toBe("pending");
    expect(await stockOf(product.id, "M")).toBe(3);
  });

  it("frees expired reservations before taking a new order", async () => {
    const product = await createProduct({ stock: { M: 1 } });
    loginAs(await createUser());
    const abandoned = await placeOrder(product.id);
    await endReservation(abandoned.id);

    loginAs(await createUser());
    const res = await createOrder(deliveryAddress, [
      { productId: product.id, quantity: 1, size: "M" },
    ]);

    expect(res.ok).toBe(true);
    expect(await statusOf(abandoned.id)).toBe("cancelled");
    expect(await stockOf(product.id, "M")).toBe(0);
  });

  it("shows an expired order as cancelled when it is viewed", async () => {
    loginAs(await createUser());
    const product = await createProduct();
    const order = await placeOrder(product.id);
    await endReservation(order.id);

    expect((await getOrder(order.id)).value?.status).toBe("cancelled");
  });
});

describe("expire orders cron", () => {
  const call = (authorization?: string) =>
    expireOrdersCron(
      new Request("http://localhost/api/cron/expire-orders", {
        headers: authorization ? { authorization } : {},
      })
    );

  it("rejects calls without the secret", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");

    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
  });

  it("is disabled when no secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "");

    expect((await call("Bearer ")).status).toBe(401);
  });

  it("expires reservations", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    loginAs(await createUser());
    const product = await createProduct();
    const order = await placeOrder(product.id);
    await endReservation(order.id);

    const res = await call("Bearer s3cret");

    expect(await res.json()).toEqual({ expired: 1 });
    expect(await statusOf(order.id)).toBe("cancelled");
  });
});
