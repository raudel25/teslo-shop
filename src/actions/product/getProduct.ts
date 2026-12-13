"use server";

import {
  ApiResponse,
  PaginatedRequest,
  PaginatedResponse,
  Product,
} from "@/interfaces";
import prisma from "@/lib/prisma";
import { toProduct } from "@/lib/product-mapper";

interface FilterProps {
  category?: string;
}

export async function getPaginatedProducts(
  { take = 12, page = 1 }: PaginatedRequest,
  { category }: FilterProps
): Promise<ApiResponse<PaginatedResponse<Product>>> {
  const products = await prisma.product.findMany({
    take: take,
    skip: (page - 1) * take,
    include: {
      images: { select: { url: true, id: true } },
      category: { select: { label: true } },
    },
    where: { category: { slug: category } },
  });

  const totalProducts = await prisma.product.count({
    where: { category: { slug: category } },
  });
  const totalPages = Math.ceil(totalProducts / take);

  return {
    ok: true,
    value: {
      current: page,
      total: totalPages,
      data: products.map(toProduct),
    },
  };
}

export async function getProductBySlug(
  slug: string
): Promise<ApiResponse<Product>> {
  const product = await prisma.product.findUnique({
    where: { slug: slug },
    include: {
      images: { select: { url: true, id: true } },
      category: { select: { label: true } },
    },
  });

  if (!product) return { ok: false, message: "Not found product" };

  return {
    ok: true,
    value: toProduct(product),
  };
}

export async function searchProducts(
  query: string,
  { page = 1, take = 12 }: PaginatedRequest
): Promise<ApiResponse<PaginatedResponse<Product>>> {
  // Matches the query anywhere in the title or slug, or a close typo of the
  // whole title. LIKE wildcards typed by the user are matched literally.
  const contains = `%${query.replace(/[\\%_]/g, "\\$&")}%`;

  const products = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id
    FROM "Product"
    WHERE levenshtein(title, ${query}) < 5 OR levenshtein(slug, ${query}) < 5
          OR title ILIKE ${contains} OR slug ILIKE ${contains}
    ORDER BY LEAST(levenshtein(title, ${query}), levenshtein(slug, ${query}))
    LIMIT ${take} OFFSET ${(page - 1) * take};
  `;

  const count = await prisma.$queryRaw<{ count: BigInt }[]>`
    SELECT COUNT(*) AS count
    FROM "Product"
    WHERE levenshtein(title, ${query}) < 5 OR levenshtein(slug, ${query}) < 5
          OR title ILIKE ${contains} OR slug ILIKE ${contains}
  `;

  const totalProducts = Number(count[0].count);
  const totalPages = Math.ceil(totalProducts / take);

  const productIds = products.map((product) => product.id);

  const productsWithRelations = await prisma.product.findMany({
    where: { id: { in: productIds } },
    include: {
      images: { select: { url: true, id: true } },
      category: { select: { label: true } },
    },
  });

  return {
    ok: true,
    value: {
      current: page,
      total: totalPages,
      // findMany doesn't keep the relevance order of the search query.
      data: productIds
        .map((id) => productsWithRelations.find((p) => p.id === id)!)
        .map(toProduct),
    },
  };
}
