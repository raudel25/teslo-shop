"use server";

import { Address, ApiResponse, Order, Size } from "@/interfaces";
import { TAX_PERCENT } from "@/conf/order";
import { getSessionUser } from "@/lib/auth-guard";
import { toErrorMessage, UserFacingError } from "@/lib/errors";
import prisma from "@/lib/prisma";
import { z } from "zod";

interface ProductOrderAction {
  productId: string;
  quantity: number;
  size: Size;
}

const addressSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  address: z.string().trim().min(1),
  address2: z.string().trim().optional(),
  postalCode: z.string().trim().min(1),
  city: z.string().trim().min(1),
  countryId: z.string().min(1),
  phone: z.string().trim().min(1),
});

const orderProductsSchema = z
  .array(
    z.object({
      productId: z.string().uuid(),
      quantity: z.number().int().positive(),
      size: z.enum(["XS", "S", "M", "L", "XL", "XXL", "XXXL"]),
    })
  )
  .min(1);

export async function createOrder(
  deliveryAddress: Address,
  orderProducts: ProductOrderAction[]
): Promise<ApiResponse<Order>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Unauthorized" };
  const userId = user.id;

  const addressParsed = addressSchema.safeParse(deliveryAddress);
  if (!addressParsed.success) return { ok: false, message: "Invalid address" };

  const productsParsed = orderProductsSchema.safeParse(orderProducts);
  if (!productsParsed.success)
    return { ok: false, message: "Invalid products" };

  const lines = productsParsed.data;

  // The same product can appear several times with different sizes, but the
  // stock is per product, so it's checked against the total quantity.
  const quantityByProduct = new Map<string, number>();
  lines.forEach((l) =>
    quantityByProduct.set(
      l.productId,
      (quantityByProduct.get(l.productId) ?? 0) + l.quantity
    )
  );

  const tax = TAX_PERCENT;

  try {
    const order = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { id: { in: Array.from(quantityByProduct.keys()) } },
      });

      if (products.length !== quantityByProduct.size)
        throw new UserFacingError("Not found product");

      for (const line of lines) {
        const product = products.find((p) => p.id === line.productId)!;
        if (!product.sizes.includes(line.size))
          throw new UserFacingError(`Size ${line.size} not available for ${product.title}`);
      }

      // Conditional decrement: the row is only updated if there is enough
      // stock at that moment, so concurrent orders can't oversell.
      for (const [productId, quantity] of Array.from(quantityByProduct)) {
        const { count } = await tx.product.updateMany({
          where: { id: productId, inStock: { gte: quantity } },
          data: { inStock: { decrement: quantity } },
        });

        if (count === 0) {
          const product = products.find((p) => p.id === productId)!;
          throw new UserFacingError(`Not enough stock for ${product.title}`);
        }
      }

      const order = await tx.order.create({
        data: {
          userId: userId,
          tax: tax,
          deliveryAddress: { ...addressParsed.data },
        },
      });

      await tx.orderProduct.createMany({
        data: lines.map((l) => {
          const product = products.find((p) => p.id === l.productId)!;
          return {
            quantity: l.quantity,
            size: l.size,
            price: product.price,
            productId: product.id,
            orderId: order.id,
          };
        }),
      });

      return order;
    });

    return {
      ok: true,
      value: {
        ...order,
        tax: order.tax.toNumber(),
        deliveryAddress: order.deliveryAddress as any,
        orderProducts: [],
      },
    };
  } catch (error) {
    return { ok: false, message: toErrorMessage(error) };
  }
}
