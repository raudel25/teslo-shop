import type { Prisma } from "@prisma/client";
import { restock, transitionOrder, type EventNote } from "@/lib/order-status";
import { CURRENCY, refundCapture, type PayPalCapture } from "@/lib/paypal";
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

// Records a refund: paid -> refunded, and its units back to stock (refunds
// happen before shipping). Returns whether the order changed, so a refund
// that is reported twice is only applied once.
export const markAsRefunded = (orderId: string, note: EventNote) =>
  prisma.$transaction(async (tx) => {
    if (!(await transitionOrder(tx, orderId, "refunded", { note })))
      return false;

    await restock(tx, orderId);
    return true;
  });

// Returns the money of a paid order through PayPal, then records it. PayPal
// goes first: the order only changes once the money is returned.
export async function refundOrder(
  orderId: string,
  note: EventNote
): Promise<"refunded" | "not-refundable" | "failed"> {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (order?.status !== "paid" || !order.paypalCaptureId)
    return "not-refundable";

  if (!(await refundCapture(order.paypalCaptureId))) return "failed";

  await markAsRefunded(orderId, note);
  return "refunded";
}
