import type { Prisma } from "@prisma/client";
import { transitionOrder } from "@/lib/order-status";
import { CURRENCY, type PayPalCapture } from "@/lib/paypal";
import prisma from "@/lib/prisma";
import { getOrderTotalCents } from "@/utils";

export interface OrderWithLines {
  id: string;
  tax: Prisma.Decimal;
  orderProducts: { price: Prisma.Decimal; quantity: number }[];
}

export const orderLinesInclude = {
  orderProducts: { select: { price: true, quantity: true } },
} satisfies Prisma.OrderInclude;

// The total to charge, from the prices and tax stored in the order.
export const getTotalCents = (order: OrderWithLines) =>
  getOrderTotalCents(
    order.orderProducts.map((p) => ({ ...p, price: p.price.toNumber() })),
    order.tax.toNumber()
  );

// A capture pays an order only if it is completed and has the order's
// invoice id, currency and exact total.
export const captureMatchesOrder = (
  capture: PayPalCapture,
  order: OrderWithLines
) =>
  capture.status === "COMPLETED" &&
  capture.invoiceId === order.id &&
  capture.amount.currency_code === CURRENCY &&
  Math.round(Number(capture.amount.value) * 100) === getTotalCents(order);

// Marks an order as paid by a capture. Only a pending order can be paid, so
// a second notification of the same payment doesn't change anything.
// Returns whether the order changed.
export const markAsPaid = (orderId: string, captureId: string) =>
  prisma.$transaction((tx) =>
    transitionOrder(tx, orderId, "paid", {
      data: { paidAt: new Date(), paypalCaptureId: captureId },
    })
  );
