"use server";

import { Address, ApiResponse } from "@/interfaces";
import { getSessionUser } from "@/lib/auth-guard";
import prisma from "@/lib/prisma";

export async function getAddress(): Promise<ApiResponse<Address>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Unauthorized" };

  const address = await prisma.address.findUnique({
    where: { userId: user.id },
  });

  if (!address) return { ok: false, message: "Not found address" };

  return {
    ok: true,
    value: { ...address, address2: address.address2 ?? undefined },
  };
}
