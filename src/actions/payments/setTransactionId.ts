"use server";

import { ApiResponse } from "@/interfaces";
import { getSessionUser } from "@/lib/auth-guard";
import prisma from "@/lib/prisma";

export async function setTransactionId(
  orderId: string,
  transactionId: string
): Promise<ApiResponse<{}>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Unauthorized" };

  const { count } = await prisma.order.updateMany({
    where: { id: orderId, userId: user.id, paidAt: null },
    data: { transactionId: transactionId },
  });

  if (count === 0) return { ok: false, message: "Not found order" };

  return { ok: true };
}
