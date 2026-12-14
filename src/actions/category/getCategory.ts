"use server";

import { getTranslations } from "next-intl/server";
import { ApiResponse, Category } from "@/interfaces";
import prisma from "@/lib/prisma";

export async function getCategoryBySlug(
  slug: string
): Promise<ApiResponse<Category>> {
  const t = await getTranslations("errors");
  const category = await prisma.category.findUnique({ where: { slug: slug } });

  if (!category) return { ok: false, message: t("categoryNotFound") };

  return { ok: true, value: category! };
}

export async function getCategories(): Promise<ApiResponse<Category[]>> {
  const t = await getTranslations("errors");
  const category = await prisma.category.findMany({});

  return { ok: true, value: category };
}
