"use server";

import { getTranslations } from "next-intl/server";
import { ApiResponse } from "@/interfaces";
import { getAdminUser, getSessionUser } from "@/lib/auth-guard";
import { restock, transitionOrder, type EventNote } from "@/lib/order-status";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";

// Refunds go through PayPal, so they aren't a plain status change.
const adminStatusSchema = z.enum(["shipped", "delivered", "cancelled"]);

export async function updateOrderStatus(
  orderId: string,
  status: string
): Promise<ApiResponse<{}>> {
  const t = await getTranslations("errors");
  if (!(await getAdminUser())) return { ok: false, message: t("unauthorized") };

  const parsed = adminStatusSchema.safeParse(status);
  if (!parsed.success) return { ok: false, message: t("invalidStatus") };

  const changed =
    parsed.data === "cancelled"
      ? await cancel(orderId, "cancelled_by_store")
      : await prisma.$transaction((tx) =>
          transitionOrder(tx, orderId, parsed.data)
        );

  if (!changed)
    return { ok: false, message: t("cantMarkAs", { status: (await getTranslations("orderStatus"))(parsed.data) }) };

  revalidateOrder(orderId);
  return { ok: true };
}

// Customers can cancel their own orders while they are unpaid.
export async function cancelOrder(orderId: string): Promise<ApiResponse<{}>> {
  const t = await getTranslations("errors");
  const user = await getSessionUser();
  if (!user) return { ok: false, message: t("unauthorized") };

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
  });
  if (!order) return { ok: false, message: t("orderNotFound") };

  if (!(await cancel(orderId, "cancelled_by_customer")))
    return { ok: false, message: t("onlyUnpaidCancel") };

  revalidateOrder(orderId);
  return { ok: true };
}

// The status change and the restock happen together or not at all.
const cancel = (orderId: string, note: EventNote) =>
  prisma.$transaction(async (tx) => {
    if (!(await transitionOrder(tx, orderId, "cancelled", { note })))
      return false;

    await restock(tx, orderId);
    return true;
  });

const revalidateOrder = (orderId: string) => {
  revalidatePath(`/orders/${orderId}`);
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
};
