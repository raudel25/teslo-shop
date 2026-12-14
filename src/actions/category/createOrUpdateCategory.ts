"use server";

import { getTranslations } from "next-intl/server";
import { ApiResponse } from "@/interfaces";
import { getAdminUser } from "@/lib/auth-guard";
import { toErrorMessage, UserFacingError } from "@/lib/errors";
import prisma from "@/lib/prisma";
import { Category } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toSlug } from "@/utils";

const categorySchema = z.object({
  id: z.string().uuid().optional().nullable(),
  title: z.string().min(3).max(255),
  subTitle: z.string().min(3).max(255).optional().nullable(),
  label: z.string().min(3).max(255),
  slug: z.string().transform(toSlug).pipe(z.string().min(3).max(255)),
  isMain: z.preprocess((val) => {
    if (typeof val === "string") {
      return val.toLowerCase() === "true";
    }
    return val;
  }, z.boolean()),
});

export async function createOrUpdateCategory(
  formData: FormData
): Promise<ApiResponse<Category>> {
  const t = await getTranslations("errors");
  if (!(await getAdminUser())) return { ok: false, message: t("unauthorized") };

  const data = Object.fromEntries(formData);

  const categoryParsed = categorySchema.safeParse(data);

  if (!categoryParsed.success)
    return { ok: false, message: t("invalidFormData") };

  const { id, ...category } = categoryParsed.data;


  try {
    const c = await prisma.$transaction(async (tx) => {
      let c;
      if (
        await tx.category.findFirst({
          where: { slug: category.slug, NOT: id ? { id: id } : undefined },
        })
      )
        throw new UserFacingError(t("categorySlugTaken"));

      if (id)
        c = await tx.category.update({
          where: { id },
          data: { ...category, subTitle: category.subTitle ?? null },
        });
      else
        c = await tx.category.create({
          data: { ...category, subTitle: category.subTitle ?? null },
        });

      revalidatePath("/admin/categories");
      revalidatePath(`/admin/category/${c.slug}`);
      revalidatePath("/admin/products");

      return c;
    });
    return { ok: true, value: c };
  } catch (error) {
    return { ok: false, message: await toErrorMessage(error) };
  }
}
