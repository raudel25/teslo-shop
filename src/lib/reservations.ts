import { RESERVATION_MINUTES } from "@/conf/order";
import { restock, transitionOrder } from "@/lib/order-status";
import prisma from "@/lib/prisma";

export const minutesFrom = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * 60_000);

export const reservationEnd = (now = new Date()) =>
  minutesFrom(now, RESERVATION_MINUTES);

const expiredAt = (now: Date) => ({
  status: "pending" as const,
  reservedUntil: { lt: now },
});

// Cancels the unpaid orders whose reservation ended and returns their units
// to stock. Runs before placing an order (so expired reservations don't block
// it), when an order is viewed, and from the cron route. Pass an order id to
// only check that order. Returns how many orders expired.
export async function expireReservations({
  now = new Date(),
  orderId,
}: { now?: Date; orderId?: string } = {}) {
  const orders = await prisma.order.findMany({
    where: { ...expiredAt(now), ...(orderId && { id: orderId }) },
    select: { id: true },
  });

  let count = 0;
  for (const { id } of orders) if (await expireOrder(id, now)) count++;
  return count;
}

// Expires one order if its reservation ended. The condition is checked in
// the update itself: a capture in progress may have extended the reservation
// since the order was read, and then it must not expire.
export const expireOrder = (orderId: string, now = new Date()) =>
  prisma.$transaction(async (tx) => {
    if (
      !(await transitionOrder(tx, orderId, "cancelled", {
        note: "reservation_expired",
        where: expiredAt(now),
      }))
    )
      return false;

    await restock(tx, orderId);
    return true;
  });
