"use server";

import { getTranslations } from "next-intl/server";
import {
  ApiResponse,
  CartProduct,
  Order,
  OrderStatus,
  PaginatedRequest,
  PaginatedResponse,
} from "@/interfaces";
import { getAdminUser, getSessionUser } from "@/lib/auth-guard";
import prisma from "@/lib/prisma";
import { expireReservations } from "@/lib/reservations";
import type { Prisma } from "@prisma/client";

interface OrderProductWithProduct {
  productId: string;
  quantity: number;
  size: CartProduct["size"];
  price: Prisma.Decimal;
  product: { slug: string; title: string; images: { url: string }[] };
}

// Products can have no images; the UI falls back to a placeholder.
const toCartProduct = (p: OrderProductWithProduct): CartProduct => ({
  id: p.productId,
  slug: p.product.slug,
  quantity: p.quantity,
  size: p.size,
  price: p.price.toNumber(),
  title: p.product.title,
  image: p.product.images[0]?.url,
  inStock: 0,
});

export async function getOrder(orderId: string): Promise<ApiResponse<Order>> {
  const t = await getTranslations("errors");
  const user = await getSessionUser();
  if (!user) return { ok: false, message: t("unauthorized") };

  // An unpaid order whose reservation ended is shown as cancelled.
  await expireReservations({ orderId });

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      events: { orderBy: { createdAt: "asc" } },
      orderProducts: {
        include: {
          product: {
            include: { images: { select: { url: true } } },
          },
        },
      },
    },
  });

  if (!order) return { ok: false, message: t("orderNotFound") };

  // Same response as a missing order so order ids can't be probed.
  if (order.userId !== user.id && !(await getAdminUser()))
    return { ok: false, message: t("orderNotFound") };

  return {
    ok: true,
    value: {
      ...order,
      tax: order.tax.toNumber(),
      deliveryAddress: order.deliveryAddress as any,
      orderProducts: order.orderProducts.map(toCartProduct),
    },
  };
}

// Polled by the order page while it waits for a payment to be confirmed
// (by the capture or, if that fails, by the PayPal webhook).
export async function getOrderStatus(
  orderId: string
): Promise<ApiResponse<OrderStatus>> {
  const t = await getTranslations("errors");
  const user = await getSessionUser();
  if (!user) return { ok: false, message: t("unauthorized") };

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
    select: { status: true },
  });
  if (!order) return { ok: false, message: t("orderNotFound") };

  return { ok: true, value: order.status };
}

export async function getOrdersByUser({
  take = 12,
  page = 1,
}: PaginatedRequest): Promise<ApiResponse<PaginatedResponse<Order>>> {
  const t = await getTranslations("errors");
  const user = await getSessionUser();
  if (!user) return { ok: false, message: t("unauthorized") };
  const userId = user.id;

  const orders = await prisma.order.findMany({
    take: take,
    skip: (page - 1) * take,
    orderBy: { createdAt: "desc" },
    where: { userId: userId },
    include: {
      events: { orderBy: { createdAt: "asc" } },
      orderProducts: {
        include: {
          product: {
            include: { images: { select: { url: true } } },
          },
        },
      },
    },
  });

  const totalOrders = await prisma.order.count({
    where: { userId: userId },
  });
  const totalPages = Math.ceil(totalOrders / take);

  return {
    ok: true,
    value: {
      total: totalPages,
      current: page,
      data: orders.map((order) => ({
        ...order,
        tax: order.tax.toNumber(),
        deliveryAddress: order.deliveryAddress as any,
        orderProducts: order.orderProducts.map(toCartProduct),
      })),
    },
  };
}

export async function getOrders({
  take = 12,
  page = 1,
}: PaginatedRequest): Promise<ApiResponse<PaginatedResponse<Order>>> {
  const t = await getTranslations("errors");
  if (!(await getAdminUser())) return { ok: false, message: t("unauthorized") };

  const orders = await prisma.order.findMany({
    take: take,
    skip: (page - 1) * take,
    orderBy: { createdAt: "desc" },
    include: {
      events: { orderBy: { createdAt: "asc" } },
      orderProducts: {
        include: {
          product: {
            include: { images: { select: { url: true } } },
          },
        },
      },
    },
  });

  const totalOrders = await prisma.order.count({});
  const totalPages = Math.ceil(totalOrders / take);

  return {
    ok: true,
    value: {
      total: totalPages,
      current: page,
      data: orders.map((order) => ({
        ...order,
        tax: order.tax.toNumber(),
        deliveryAddress: order.deliveryAddress as any,
        orderProducts: order.orderProducts.map(toCartProduct),
      })),
    },
  };
}
