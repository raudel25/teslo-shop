import type { OrderStatus, Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

// Allowed changes of status. cancelled, delivered and refunded are final.
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["paid", "cancelled"],
  paid: ["shipped", "refunded"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
  refunded: [],
};

// Notes of the timeline events. They are stored as codes and translated by
// the UI (messages: orderStatus.notes).
export const EVENT_NOTES = [
  "cancelled_by_customer",
  "cancelled_by_store",
  "reservation_expired",
  "refunded_by_store",
  "refunded_in_paypal",
  "late_payment_refunded",
] as const;
export type EventNote = (typeof EVENT_NOTES)[number];

export const nextStatuses = (status: OrderStatus) => TRANSITIONS[status];

const previousStatuses = (to: OrderStatus) =>
  (Object.keys(TRANSITIONS) as OrderStatus[]).filter((from) =>
    TRANSITIONS[from].includes(to)
  );

// Moves an order to `to` and records it in its timeline. The update only
// applies if the order is in a status that allows it at that moment, so
// concurrent changes (a payment and an expiration) can't both win. Returns
// whether the order changed. `where` adds conditions that must also hold.
export async function transitionOrder(
  tx: Tx,
  orderId: string,
  to: OrderStatus,
  {
    note,
    data,
    where,
  }: {
    note?: EventNote;
    data?: Prisma.OrderUpdateManyMutationInput;
    where?: Prisma.OrderWhereInput;
  } = {}
) {
  const { count } = await tx.order.updateMany({
    where: { ...where, id: orderId, status: { in: previousStatuses(to) } },
    data: { ...data, status: to },
  });
  if (count === 0) return false;

  await tx.orderEvent.create({ data: { orderId, status: to, note } });
  return true;
}

// Gives the units of an order back to the stock of each size. Sizes that are
// no longer offered are skipped.
export async function restock(tx: Tx, orderId: string) {
  const lines = await tx.orderProduct.findMany({ where: { orderId } });

  for (const { productId, size, quantity } of lines) {
    await tx.productVariant.updateMany({
      where: { productId, size },
      data: { stock: { increment: quantity } },
    });
  }
}
