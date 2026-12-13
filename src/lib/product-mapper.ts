import type { Prisma } from "@prisma/client";
import type { Product } from "@/interfaces";
import { SIZES } from "@/conf/sizes";

// Relations every product returned to the UI needs.
export const productInclude = {
  images: { select: { url: true, id: true } },
  category: { select: { label: true } },
  variants: { select: { size: true, stock: true } },
} satisfies Prisma.ProductInclude;

type ProductWithRelations = Prisma.ProductGetPayload<{
  include: typeof productInclude;
}>;

// Prisma returns prices as Decimal, which can't be passed to client
// components, so they are converted at the boundary.
export const toProduct = (p: ProductWithRelations): Product => ({
  ...p,
  price: p.price.toNumber(),
  category: p.category.label,
  images: p.images,
  variants: [...p.variants].sort(
    (a, b) => SIZES.indexOf(a.size) - SIZES.indexOf(b.size)
  ),
});
