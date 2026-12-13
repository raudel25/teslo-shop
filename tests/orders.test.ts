import { describe, expect, it } from "vitest";
import prisma from "@/lib/prisma";
import { createOrder } from "@/actions/order/createOrder";
import { getOrder } from "@/actions/order/getOrder";
import { TAX_PERCENT } from "@/conf/order";
import type { Address, Size } from "@/interfaces";
import { createProduct, createUser, deliveryAddress, loginAs } from "./helpers";

const stockOf = async (id: string) =>
  (await prisma.product.findUniqueOrThrow({ where: { id } })).inStock;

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

  it("uses the database price and decrements the stock", async () => {
    const user = await createUser();
    const product = await createProduct({ price: 25, inStock: 5 });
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
    expect(await stockOf(product.id)).toBe(3);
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
    const product = await createProduct({ inStock: 5 });

    const res = await createOrder(deliveryAddress, [line(product.id, quantity)]);

    expect(res.ok).toBe(false);
    expect(await stockOf(product.id)).toBe(5);
  });

  it("rejects an empty order", async () => {
    loginAs(await createUser());

    expect((await createOrder(deliveryAddress, [])).ok).toBe(false);
  });

  it("rejects a size the product doesn't offer", async () => {
    loginAs(await createUser());
    const product = await createProduct({ sizes: ["M"] });

    const res = await createOrder(deliveryAddress, [line(product.id, 1, "XL")]);

    expect(res.ok).toBe(false);
    expect(await stockOf(product.id)).toBe(5);
  });

  it("rolls back every stock change when one product has no stock", async () => {
    loginAs(await createUser());
    const available = await createProduct({ inStock: 5 });
    const scarce = await createProduct({ inStock: 1 });

    const res = await createOrder(deliveryAddress, [
      line(available.id, 2),
      line(scarce.id, 2),
    ]);

    expect(res.ok).toBe(false);
    expect(await stockOf(available.id)).toBe(5);
    expect(await stockOf(scarce.id)).toBe(1);
    expect(await prisma.order.count()).toBe(0);
  });

  it("checks the stock against the total quantity across sizes", async () => {
    loginAs(await createUser());
    const product = await createProduct({ inStock: 3, sizes: ["M", "L"] });

    const res = await createOrder(deliveryAddress, [
      line(product.id, 2, "M"),
      line(product.id, 2, "L"),
    ]);

    expect(res.ok).toBe(false);
    expect(await stockOf(product.id)).toBe(3);
  });

  it("does not oversell under concurrent orders", async () => {
    loginAs(await createUser());
    const product = await createProduct({ inStock: 3 });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        createOrder(deliveryAddress, [line(product.id, 1)])
      )
    );

    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(await stockOf(product.id)).toBe(0);
    expect(await prisma.order.count()).toBe(3);
  });
});
