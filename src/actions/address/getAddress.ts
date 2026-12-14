"use server";

import { getTranslations } from "next-intl/server";
import { Address, ApiResponse } from "@/interfaces";
import { getSessionUser } from "@/lib/auth-guard";
import prisma from "@/lib/prisma";

export async function getAddress(): Promise<ApiResponse<Address>> {
  const t = await getTranslations("errors");
  const user = await getSessionUser();
  if (!user) return { ok: false, message: t("unauthorized") };

  const address = await prisma.address.findUnique({
    where: { userId: user.id },
  });

  if (!address) return { ok: false, message: t("addressNotFound") };

  return {
    ok: true,
    value: { ...address, address2: address.address2 ?? undefined },
  };
}
