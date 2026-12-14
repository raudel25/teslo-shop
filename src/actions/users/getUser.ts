"use server";

import { getTranslations } from "next-intl/server";
import {
  ApiResponse,
  PaginatedRequest,
  PaginatedResponse,
  User,
} from "@/interfaces";
import { getAdminUser } from "@/lib/auth-guard";
import prisma from "@/lib/prisma";

export async function getPaginatedUsers({
  take = 12,
  page = 1,
}: PaginatedRequest): Promise<ApiResponse<PaginatedResponse<User>>> {
  const t = await getTranslations("errors");
  if (!(await getAdminUser())) return { ok: false, message: t("unauthorized") };

  // Explicit select so password hashes never leave the server.
  const users = await prisma.user.findMany({
    take: take,
    skip: (page - 1) * take,
    select: {
      id: true,
      name: true,
      email: true,
      verifiedEmail: true,
      role: true,
      image: true,
    },
  });

  const totalUsers = await prisma.user.count({});
  const totalPages = Math.ceil(totalUsers / take);

  return {
    ok: true,
    value: {
      current: page,
      total: totalPages,
      data: users.map((u) => ({
        ...u,
      })),
    },
  };
}
