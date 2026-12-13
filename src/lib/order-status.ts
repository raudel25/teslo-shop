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

export const nextStatuses = (status: OrderStatus) => TRANSITIONS[status];

const previousStatuses = (to: OrderStatus) =>
  (Object.keys(TRANSITIONS) as OrderStatus[]).filter((from) =>
    TRANSITIONS[from].includes(to)
  );

// Moves an order to `to` and records it in its timeline. The update only
// applies if the order is in a status that allows it at that moment, so
// concurrent changes (a payment and an expiration) can't both win. Returns
// whether the order changed.
export async function transitionOrder(
  tx: Tx,
  orderId: string,
  to: OrderStatus,
  { note, data }: { note?: string; data?: Prisma.OrderUpdateManyMutationInput } = {}
) {
  const { count } = await tx.order.updateMany({
    where: { id: orderId, status: { in: previousStatuses(to) } },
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
