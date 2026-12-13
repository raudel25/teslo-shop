import { describe, expect, it } from "vitest";
import prisma from "@/lib/prisma";
import { createOrder } from "@/actions/order/createOrder";
import { getOrder } from "@/actions/order/getOrder";
import { TAX_PERCENT } from "@/conf/order";
import type { Address, Size } from "@/interfaces";
import {
  createProduct,
  createUser,
  deliveryAddress,
  loginAs,
  stockOf,
} from "./helpers";

const line = (productId: string, quantity: number, size: Size = "M") => ({
  productId,
  quantity,
  size,
});

describe("createOrder", () => {
  it("rejects anonymous users", async () => {
    const product = await createProduct();

    const res = await createOrder(deliveryAddress, [line(product.id, 1)]);

    expect(res).toEqual({ ok: false, message: "Unauthorized" });
  });

  it("uses the database price and decrements the stock of the size", async () => {
    const user = await createUser();
    const product = await createProduct({ price: 25, stock: { M: 5, L: 5 } });
    loginAs(user);

    // Extra fields sent by the client (like a price) must be ignored.
    const tampered = { ...line(product.id, 2), price: 0.01 };
    const res = await createOrder(deliveryAddress, [tampered]);

    expect(res.ok).toBe(true);
    const [orderLine] = await prisma.orderProduct.findMany({
      where: { orderId: res.value!.id },
    });
    expect(orderLine.price.toString()).toBe("25");
    expect(orderLine.quantity).toBe(2);
    expect(await stockOf(product.id, "M")).toBe(3);
    expect(await stockOf(product.id, "L")).toBe(5);
  });

  it("stores cent prices exactly and returns plain numbers", async () => {
    const user = await createUser();
    const product = await createProduct({ price: 19.99 });
    loginAs(user);

    const res = await createOrder(deliveryAddress, [line(product.id, 3)]);
    expect(res.value?.tax).toBe(TAX_PERCENT);

    // Decimal objects can't be passed to client components.
    const order = (await getOrder(res.value!.id)).value!;
    expect(typeof order.tax).toBe("number");
    expect(order.orderProducts[0].price).toBe(19.99);
  });

  it("does not store extra fields in the delivery address", async () => {
    loginAs(await createUser());
    const product = await createProduct();

    const address = { ...deliveryAddress, rememberAddress: true } as Address;
    const res = await createOrder(address, [line(product.id, 1)]);

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: res.value!.id },
    });
    expect(order.deliveryAddress).not.toHaveProperty("rememberAddress");
  });

  it.each([
    ["zero", 0],
    ["negative", -3],
    ["fractional", 1.5],
  ])("rejects a %s quantity", async (_, quantity) => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 5 } });

    const res = await createOrder(deliveryAddress, [line(product.id, quantity)]);

    expect(res.ok).toBe(false);
    expect(await stockOf(product.id, "M")).toBe(5);
  });

  it("rejects an empty order", async () => {
    loginAs(await createUser());

    expect((await createOrder(deliveryAddress, [])).ok).toBe(false);
  });

  it("rejects a size the product doesn't offer", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 5 } });

    const res = await createOrder(deliveryAddress, [line(product.id, 1, "XL")]);

    expect(res).toEqual({
      ok: false,
      message: `Size XL not available for ${product.title}`,
    });
    expect(await stockOf(product.id, "M")).toBe(5);
  });

  it("rejects a sold out size even if other sizes have stock", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 0, L: 10 } });

    const res = await createOrder(deliveryAddress, [line(product.id, 1, "M")]);

    expect(res).toEqual({
      ok: false,
      message: `Not enough stock for ${product.title} (M)`,
    });
    expect(await stockOf(product.id, "L")).toBe(10);
  });

  it("tracks the stock of each size independently", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 2, L: 2 } });

    const res = await createOrder(deliveryAddress, [
      line(product.id, 2, "M"),
      line(product.id, 2, "L"),
    ]);

    expect(res.ok).toBe(true);
    expect(await stockOf(product.id, "M")).toBe(0);
    expect(await stockOf(product.id, "L")).toBe(0);
  });

  it("adds up repeated lines of the same size before checking stock", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 3 } });

    const res = await createOrder(deliveryAddress, [
      line(product.id, 2, "M"),
      line(product.id, 2, "M"),
    ]);

    expect(res.ok).toBe(false);
    expect(await stockOf(product.id, "M")).toBe(3);
  });

  it("rolls back every stock change when one line has no stock", async () => {
    loginAs(await createUser());
    const available = await createProduct({ stock: { M: 5 } });
    const scarce = await createProduct({ stock: { M: 1 } });

    const res = await createOrder(deliveryAddress, [
      line(available.id, 2),
      line(scarce.id, 2),
    ]);

    expect(res.ok).toBe(false);
    expect(await stockOf(available.id, "M")).toBe(5);
    expect(await stockOf(scarce.id, "M")).toBe(1);
    expect(await prisma.order.count()).toBe(0);
  });

  it("does not oversell under concurrent orders", async () => {
    loginAs(await createUser());
    const product = await createProduct({ stock: { M: 3, L: 100 } });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        createOrder(deliveryAddress, [line(product.id, 1, "M")])
      )
    );

    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(await stockOf(product.id, "M")).toBe(0);
    expect(await stockOf(product.id, "L")).toBe(100);
    expect(await prisma.order.count()).toBe(3);
  });

  it("can't take the stock below zero even bypassing the action", async () => {
    const product = await createProduct({ stock: { M: 1 } });

    // The CHECK constraint is the last line of defense.
    await expect(
      prisma.productVariant.update({
        where: { productId_size: { productId: product.id, size: "M" } },
        data: { stock: { decrement: 2 } },
      })
    ).rejects.toThrow();
    expect(await stockOf(product.id, "M")).toBe(1);
  });
});
