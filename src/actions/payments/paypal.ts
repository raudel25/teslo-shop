"use server";

import { CAPTURE_GRACE_MINUTES } from "@/conf/order";
import { ApiResponse } from "@/interfaces";
import { getAdminUser, getSessionUser } from "@/lib/auth-guard";
import {
  captureMatchesOrder,
  getTotalCents,
  markAsPaid,
  orderLinesInclude,
  refundOrder,
} from "@/lib/payments";
import { captureCheckoutOrder, createCheckoutOrder } from "@/lib/paypal";
import prisma from "@/lib/prisma";
import { expireReservations, minutesFrom } from "@/lib/reservations";
import { centsToAmount } from "@/utils";
import { revalidatePath } from "next/cache";

const EXPIRED_MESSAGE =
  "Your reservation expired, so nothing was charged. Please place the order again";

// The PayPal order is created on the server so the client can't choose the
// amount: it's always computed from the prices stored in the order.
export async function createPayPalOrder(
  orderId: string
): Promise<ApiResponse<string>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Unauthorized" };

  await expireReservations({ orderId });

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
    include: orderLinesInclude,
  });

  if (!order) return { ok: false, message: "Not found order" };
  if (order.status === "cancelled")
    return { ok: false, message: EXPIRED_MESSAGE };
  if (order.status !== "pending")
    return { ok: false, message: "The order is already paid" };

  const paypalOrderId = await createCheckoutOrder(
    order.id,
    centsToAmount(getTotalCents(order))
  );
  if (!paypalOrderId)
    return { ok: false, message: "Cant not create the PayPal order" };

  await prisma.order.update({
    where: { id: order.id },
    data: { transactionId: paypalOrderId },
  });

  return { ok: true, value: paypalOrderId };
}

// Captures the payment after the buyer approves it in PayPal. Capturing on
// the server lets it refuse to charge an order whose reservation expired.
export async function capturePayPalOrder(
  paypalOrderId: string
): Promise<ApiResponse<{}>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Unauthorized" };

  // Look the order up by the PayPal id we stored, never by the invoice_id
  // reported back by PayPal.
  const order = await prisma.order.findFirst({
    where: { transactionId: paypalOrderId, userId: user.id },
    include: orderLinesInclude,
  });

  if (!order) return { ok: false, message: "Not found order" };
  if (["paid", "shipped", "delivered"].includes(order.status))
    return { ok: true };
  if (order.status !== "pending")
    return { ok: false, message: "This order can no longer be paid" };

  // Hold the reservation while PayPal captures, so it can't expire (and be
  // restocked) in the middle. If it already expired, don't charge.
  const now = new Date();
  const { count } = await prisma.order.updateMany({
    where: { id: order.id, status: "pending", reservedUntil: { gt: now } },
    data: { reservedUntil: minutesFrom(now, CAPTURE_GRACE_MINUTES) },
  });
  if (count === 0) {
    await expireReservations({ orderId: order.id });
    revalidatePath(`/orders/${order.id}`);
    return { ok: false, message: EXPIRED_MESSAGE };
  }

  const capture = await captureCheckoutOrder(paypalOrderId);
  if (!capture)
    return { ok: false, message: "The payment couldn't be completed" };

  // The PayPal order was created by the server with this order's total, so
  // a mismatch means something is very wrong: don't mark it as paid.
  if (!captureMatchesOrder(capture, order)) {
    console.error("PayPal capture doesn't match the order", order.id, capture);
    return { ok: false, message: "The payment does not match the order" };
  }

  await markAsPaid(order.id, capture.id);
  revalidatePath(`/orders/${order.id}`);

  return { ok: true };
}

// Returns the money of a paid order (before it is shipped) and its units to
// stock.
export async function refundPayPalOrder(
  orderId: string
): Promise<ApiResponse<{}>> {
  if (!(await getAdminUser())) return { ok: false, message: "Unauthorized" };

  const result = await refundOrder(orderId, "Refunded by the store");
  if (result === "not-refundable")
    return { ok: false, message: "Only paid orders that weren't shipped can be refunded" };
  if (result === "failed")
    return { ok: false, message: "PayPal couldn't refund the payment, try again later" };

  revalidatePath(`/orders/${orderId}`);
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  return { ok: true };
}
