"use server";

import { getTranslations } from "next-intl/server";
import { Address, ApiResponse, Order, Size } from "@/interfaces";
import { TAX_PERCENT } from "@/conf/order";
import { SIZES } from "@/conf/sizes";
import { getSessionUser } from "@/lib/auth-guard";
import { toErrorMessage, UserFacingError } from "@/lib/errors";
import prisma from "@/lib/prisma";
import { expireReservations, reservationEnd } from "@/lib/reservations";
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
      size: z.enum(SIZES),
    })
  )
  .min(1);

export async function createOrder(
  deliveryAddress: Address,
  orderProducts: ProductOrderAction[]
): Promise<ApiResponse<Order>> {
  const t = await getTranslations("errors");
  const user = await getSessionUser();
  if (!user) return { ok: false, message: t("unauthorized") };
  const userId = user.id;

  const addressParsed = addressSchema.safeParse(deliveryAddress);
  if (!addressParsed.success) return { ok: false, message: t("invalidAddress") };

  const productsParsed = orderProductsSchema.safeParse(orderProducts);
  if (!productsParsed.success)
    return { ok: false, message: t("invalidProducts") };

  const lines = productsParsed.data;

  const productIds = Array.from(new Set(lines.map((l) => l.productId)));

  // Units held by abandoned orders go back to stock before checking it.
  await expireReservations();

  const tax = TAX_PERCENT;

  try {
    const order = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        include: { variants: { select: { size: true } } },
      });

      if (products.length !== productIds.length)
        throw new UserFacingError(t("productNotFound"));

      // Each line decrements its own quantity, so repeated lines of the same
      // size are covered too: the second one finds the reduced stock.
      for (const { productId, size, quantity } of lines) {
        const product = products.find((p) => p.id === productId)!;
        if (!product.variants.some((v) => v.size === size))
          throw new UserFacingError(t("sizeNotAvailable", { size, product: product.title }));

        // Conditional decrement: the row is only updated if there is enough
        // stock of that size at that moment, so concurrent orders can't
        // oversell.
        const { count } = await tx.productVariant.updateMany({
          where: { productId, size, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });

        if (count === 0)
          throw new UserFacingError(
            t("notEnoughStock", { size, product: product.title })
          );
      }

      const order = await tx.order.create({
        data: {
          userId: userId,
          tax: tax,
          deliveryAddress: { ...addressParsed.data },
          reservedUntil: reservationEnd(),
          events: { create: { status: "pending" } },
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
        events: [],
      },
    };
  } catch (error) {
    return { ok: false, message: await toErrorMessage(error) };
  }
}
