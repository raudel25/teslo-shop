import { describe, expect, it } from "vitest";
import prisma from "@/lib/prisma";
import { createOrder } from "@/actions/order/createOrder";
import {
  cancelOrder,
  updateOrderStatus,
} from "@/actions/order/updateOrderStatus";
import {
  createProduct,
  createUser,
  deliveryAddress,
  insertOrder,
  loginAs,
  stockOf,
} from "./helpers";

const statusOf = async (id: string) =>
  (await prisma.order.findUniqueOrThrow({ where: { id } })).status;

const timelineOf = async (orderId: string) =>
  (
    await prisma.orderEvent.findMany({
      where: { orderId },
      orderBy: { createdAt: "asc" },
    })
  ).map((e) => e.status);

// An order placed through the action, so its stock is taken.
const placeOrder = async (stock = 5, quantity = 2) => {
  const customer = await createUser();
  const product = await createProduct({ stock: { M: stock } });
  loginAs(customer);
  const order = (
    await createOrder(deliveryAddress, [
      { productId: product.id, quantity, size: "M" },
    ])
  ).value!;
  return { customer, product, order };
};

describe("order lifecycle", () => {
  it("starts as pending with its creation in the timeline", async () => {
    const { order } = await placeOrder();

    expect(await statusOf(order.id)).toBe("pending");
    expect(await timelineOf(order.id)).toEqual(["pending"]);
  });

  it("lets an admin ship and then deliver a paid order", async () => {
    const customer = await createUser();
    const product = await createProduct();
    const order = await insertOrder(
      customer.id,
      [{ productId: product.id, price: 10, quantity: 1 }],
      { paidAt: new Date() }
    );
    loginAs(await createUser("admin"));

    expect(await updateOrderStatus(order.id, "shipped")).toEqual({ ok: true });
    expect(await updateOrderStatus(order.id, "delivered")).toEqual({ ok: true });

    expect(await statusOf(order.id)).toBe("delivered");
    expect(await timelineOf(order.id)).toEqual(["shipped", "delivered"]);
  });

  it.each([
    ["ship an unpaid order", "pending", "shipped"],
    ["deliver an order that wasn't shipped", "paid", "delivered"],
    ["cancel a paid order", "paid", "cancelled"],
    ["reopen a cancelled order", "cancelled", "shipped"],
  ] as const)("doesn't %s", async (_, from, to) => {
    const product = await createProduct();
    const order = await insertOrder(
      (await createUser()).id,
      [{ productId: product.id, price: 10, quantity: 1 }],
      { status: from }
    );
    loginAs(await createUser("admin"));

    const res = await updateOrderStatus(order.id, to);

    expect(res.ok).toBe(false);
    expect(await statusOf(order.id)).toBe(from);
  });

  it.each(["paid", "refunded", "pending", "whatever"])(
    "doesn't let an admin set %s directly",
    async (status) => {
      const { order } = await placeOrder();
      loginAs(await createUser("admin"));

      expect(await updateOrderStatus(order.id, status)).toEqual({
        ok: false,
        message: "Invalid status",
      });
    }
  );

  it("doesn't let customers change the status", async () => {
    const { order } = await placeOrder();

    expect(await updateOrderStatus(order.id, "cancelled")).toEqual({
      ok: false,
      message: "Unauthorized",
    });
    expect(await statusOf(order.id)).toBe("pending");
  });
});

describe("cancelling", () => {
  it("lets customers cancel their unpaid orders and restocks them", async () => {
    const { product, order } = await placeOrder(5, 2);
    expect(await stockOf(product.id, "M")).toBe(3);

    expect(await cancelOrder(order.id)).toEqual({ ok: true });

    expect(await statusOf(order.id)).toBe("cancelled");
    expect(await stockOf(product.id, "M")).toBe(5);
    const [, cancelled] = await prisma.orderEvent.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: "asc" },
    });
    expect(cancelled.note).toBe("Cancelled by the customer");
  });

  it("lets an admin cancel an unpaid order and restocks it", async () => {
    const { product, order } = await placeOrder(5, 2);
    loginAs(await createUser("admin"));

    expect(await updateOrderStatus(order.id, "cancelled")).toEqual({ ok: true });
    expect(await stockOf(product.id, "M")).toBe(5);
  });

  it("doesn't cancel a paid order", async () => {
    const { product, order } = await placeOrder(5, 2);
    await prisma.order.update({
      where: { id: order.id },
      data: { status: "paid" },
    });

    expect((await cancelOrder(order.id)).ok).toBe(false);
    expect(await stockOf(product.id, "M")).toBe(3);
  });

  it("doesn't let customers cancel other customers' orders", async () => {
    const { order } = await placeOrder();
    loginAs(await createUser());

    expect(await cancelOrder(order.id)).toEqual({
      ok: false,
      message: "Not found order",
    });
    expect(await statusOf(order.id)).toBe("pending");
  });

  it("restocks only once when cancelled twice at the same time", async () => {
    const { product, order } = await placeOrder(5, 2);

    const results = await Promise.all([
      cancelOrder(order.id),
      cancelOrder(order.id),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await stockOf(product.id, "M")).toBe(5);
    expect(await timelineOf(order.id)).toEqual(["pending", "cancelled"]);
  });
});
