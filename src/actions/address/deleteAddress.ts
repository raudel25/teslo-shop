"use server";

import { getSessionUser } from "@/lib/auth-guard";
import prisma from "@/lib/prisma";

export const deleteAddress = async () => {
  const user = await getSessionUser();
  if (!user) return;

  await prisma.address.deleteMany({
    where: { userId: user.id },
  });
};
