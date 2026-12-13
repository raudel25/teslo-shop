"use server";

import { ApiResponse, User } from "@/interfaces";
import { getAdminUser } from "@/lib/auth-guard";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function changeUserRole(
  userId: string,
  role: string
): Promise<ApiResponse<User>> {
  const currentUser = await getAdminUser();
  if (!currentUser) return { ok: false, message: "Unauthorized" };

  if (userId === currentUser.id)
    return { ok: false, message: "Cannot change the role of the current user" };
  const newRole = role === "admin" ? "admin" : "user";

  const user = await prisma.user.update({
    where: {
      id: userId,
    },
    data: {
      role: newRole,
    },
    select: userPublicFields,
  });

  revalidatePath("/admin/users");

  return {
    ok: true,
    value: user,
  };
}

const userPublicFields = {
  id: true,
  name: true,
  email: true,
  verifiedEmail: true,
  role: true,
  image: true,
} as const;
