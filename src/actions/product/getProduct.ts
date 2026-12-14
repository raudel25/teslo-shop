"use server";

import { getTranslations } from "next-intl/server";
import {
  ApiResponse,
  PaginatedRequest,
  PaginatedResponse,
  Product,
} from "@/interfaces";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import {
  searchFiltersSchema,
  TYPO_THRESHOLD,
  type SearchFilters,
} from "@/lib/search";
import { productInclude, toProduct } from "@/lib/product-mapper";

interface FilterProps {
  category?: string;
}

export async function getPaginatedProducts(
  { take = 12, page = 1 }: PaginatedRequest,
  { category }: FilterProps
): Promise<ApiResponse<PaginatedResponse<Product>>> {
  const t = await getTranslations("errors");
  const products = await prisma.product.findMany({
    take: take,
    skip: (page - 1) * take,
    include: productInclude,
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
  const t = await getTranslations("errors");
  const product = await prisma.product.findUnique({
    where: { slug: slug },
    include: productInclude,
  });

  if (!product) return { ok: false, message: t("productNotFound") };

  return {
    ok: true,
    value: toProduct(product),
  };
}

// Search with filters, from the parameters of the search page URL.
export async function searchProducts(
  params: Record<string, string | string[] | undefined>,
  take = 12
): Promise<ApiResponse<PaginatedResponse<Product> & { filters: SearchFilters }>> {
  const filters = searchFiltersSchema.parse(params);
  const { query, category, size, minPrice, maxPrice, inStock, sort, page } =
    filters;

  // LIKE wildcards typed by the user are matched literally.
  const contains = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const conditions = [
    query &&
      Prisma.sql`(p.title ILIKE ${contains} OR p.slug ILIKE ${contains}
        OR word_similarity(${query}, p.title) >= ${TYPO_THRESHOLD})`,
    category && Prisma.sql`c.slug = ${category}`,
    minPrice !== undefined && Prisma.sql`p.price >= ${minPrice}`,
    maxPrice !== undefined && Prisma.sql`p.price <= ${maxPrice}`,
    size &&
      Prisma.sql`EXISTS (SELECT 1 FROM "ProductVariant" v WHERE v."productId" = p.id
        AND v.size = ${size}::"Size" AND v.stock > 0)`,
    inStock &&
      Prisma.sql`EXISTS (SELECT 1 FROM "ProductVariant" v WHERE v."productId" = p.id
        AND v.stock > 0)`,
  ].filter((c): c is Prisma.Sql => Boolean(c));

  const where = conditions.length
    ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
    : Prisma.empty;

  const orderBy = {
    relevance: query
      ? Prisma.sql`ORDER BY similarity(p.title, ${query}) DESC, p.title`
      : Prisma.sql`ORDER BY p.title`,
    "price-asc": Prisma.sql`ORDER BY p.price ASC, p.title`,
    "price-desc": Prisma.sql`ORDER BY p.price DESC, p.title`,
  }[sort];

  const from = Prisma.sql`FROM "Product" p JOIN "Category" c ON c.id = p."categoryId"`;

  const [products, [{ count }]] = await Promise.all([
    prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id ${from} ${where} ${orderBy}
      LIMIT ${take} OFFSET ${(page - 1) * take}`,
    prisma.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*) AS count ${from} ${where}`,
  ]);

  const productIds = products.map((product) => product.id);
  const productsWithRelations = await prisma.product.findMany({
    where: { id: { in: productIds } },
    include: productInclude,
  });

  return {
    ok: true,
    value: {
      current: page,
      total: Math.ceil(Number(count) / take),
      count: Number(count),
      filters,
      // findMany doesn't keep the order of the search query.
      data: productIds
        .map((id) => productsWithRelations.find((p) => p.id === id)!)
        .map(toProduct),
    },
  };
}
