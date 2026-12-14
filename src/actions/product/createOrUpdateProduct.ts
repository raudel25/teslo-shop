"use server";

import { getTranslations } from "next-intl/server";
import { ApiResponse, Product } from "@/interfaces";
import { getAdminUser } from "@/lib/auth-guard";
import { toErrorMessage, UserFacingError } from "@/lib/errors";
import prisma from "@/lib/prisma";
import { productInclude, toProduct } from "@/lib/product-mapper";
import { SIZES } from "@/conf/sizes";
import { z } from "zod";
import { v2 as cloudinary } from "cloudinary";
import { revalidatePath } from "next/cache";
import { toSlug } from "@/utils";

cloudinary.config(process.env.CLOUDINARY_URL ?? "");

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 10;

const productSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  title: z.string().min(3).max(255),
  slug: z.string().transform(toSlug).pipe(z.string().min(3).max(255)),
  price: z.coerce
    .number()
    .min(0)
    .transform((val) => Number(val.toFixed(2))),
  description: z.string(),
  categoryId: z.string().uuid(),
  // Sent as JSON: [{ "size": "M", "stock": 3 }, ...]
  variants: z
    .string()
    .transform((val, ctx) => {
      try {
        return JSON.parse(val) as unknown;
      } catch {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid JSON" });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(
          z.object({
            size: z.enum(SIZES),
            stock: z.number().int().min(0),
          })
        )
        .min(1)
        .refine(
          (variants) => new Set(variants.map((v) => v.size)).size === variants.length,
          "Each size can only appear once"
        )
    ),
});

export async function createOrUpdateProduct(
  formData: FormData
): Promise<ApiResponse<Product>> {
  const t = await getTranslations("errors");
  if (!(await getAdminUser())) return { ok: false, message: t("unauthorized") };

  const data = Object.fromEntries(formData);

  const productParsed = productSchema.safeParse(data);

  if (!productParsed.success) return { ok: false, message: t("invalidForm") };

  // Browsers send an empty file when no image is selected.
  const files = (formData.getAll("images") as File[]).filter((f) => f.size > 0);

  const invalidImages = validateImages(files, t);
  if (invalidImages) return { ok: false, message: invalidImages };

  const { id, variants, ...product } = productParsed.data;

  // Images are uploaded before the transaction (it can't include network
  // calls), so they are removed again if saving the product fails.
  let images: string[] = [];
  let p;

  try {
    images = await uploadImages(files);

    p = await prisma.$transaction(async (tx) => {
      let p;

      if (
        await tx.product.findFirst({
          where: { slug: product.slug, NOT: id ? { id: id } : undefined },
        })
      )
        throw new UserFacingError(t("productSlugTaken"));

      if (id) {
        p = await tx.product.update({
          where: { id },
          data: {
            ...product,
            images: { create: images.map((img) => ({ url: img })) },
            // Sizes left out of the form stop being offered. Past orders
            // keep their size, they don't reference the variant.
            variants: {
              deleteMany: { size: { notIn: variants.map((v) => v.size) } },
              upsert: variants.map((v) => ({
                where: { productId_size: { productId: id, size: v.size } },
                create: v,
                update: { stock: v.stock },
              })),
            },
          },
          include: productInclude,
        });
      } else {
        p = await tx.product.create({
          data: {
            ...product,
            images: { create: images.map((img) => ({ url: img })) },
            variants: { create: variants },
          },
          include: productInclude,
        });
      }

      return p;
    });
  } catch (error) {
    await deleteFromCloudinary(images);
    return { ok: false, message: await toErrorMessage(error) };
  }

  revalidatePath("/admin/products");
  revalidatePath(`/admin/product/${product.slug}`);
  revalidatePath(`/product/${product.slug}`);

  return { ok: true, value: toProduct(p) };
}

export async function deleteProductImage(id: string): Promise<ApiResponse<{}>> {
  const t = await getTranslations("errors");
  if (!(await getAdminUser())) return { ok: false, message: t("unauthorized") };

  const image = await prisma.image.findUnique({
    where: { id },
    include: { products: { select: { slug: true } } },
  });

  if (!image) return { ok: false, message: t("imageNotFound") };

  await prisma.image.delete({ where: { id } });
  await deleteFromCloudinary([image.url]);

  revalidatePath("/admin/products");
  image.products.forEach(({ slug }) => {
    revalidatePath(`/admin/product/${slug}`);
    revalidatePath(`/product/${slug}`);
  });

  return { ok: true };
}

const validateImages = (
  files: File[],
  t: Awaited<ReturnType<typeof getTranslations<"errors">>>
): string | null => {
  if (files.length > MAX_IMAGES) return t("tooManyImages", { max: MAX_IMAGES });

  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type))
      return t("imageType", { name: file.name });
    if (file.size > MAX_IMAGE_BYTES)
      return t("imageSize", { name: file.name });
  }

  return null;
};

// Uploads every image or none: if one fails, the uploaded ones are removed.
const uploadImages = async (files: File[]): Promise<string[]> => {
  const t = await getTranslations("errors");
  const results = await Promise.allSettled(
    files.map(async (file) => {
      const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
      const result = await cloudinary.uploader.upload(
        `data:${file.type};base64,${base64}`
      );
      return result.secure_url;
    })
  );

  const uploaded = results.flatMap((r) =>
    r.status === "fulfilled" ? [r.value] : []
  );

  if (uploaded.length !== files.length) {
    results.forEach((r) => r.status === "rejected" && console.error(r.reason));
    await deleteFromCloudinary(uploaded);
    throw new UserFacingError(t("uploadFailed"));
  }

  return uploaded;
};

// https://res.cloudinary.com/<cloud>/image/upload/v123/<public_id>.<ext>
const getPublicId = (url: string) =>
  url.match(/\/upload\/(?:v\d+\/)?(.+)\.[^./]+$/)?.[1] ?? null;

// Best effort: a failure here leaves an orphan file, not a broken product.
const deleteFromCloudinary = async (urls: string[]) => {
  const publicIds = urls
    .filter((url) => url.startsWith("https://res.cloudinary.com/"))
    .map(getPublicId)
    .filter((id): id is string => id !== null);

  await Promise.all(
    publicIds.map((publicId) =>
      cloudinary.uploader.destroy(publicId).catch(console.error)
    )
  );
};
