import type { Prisma } from "@prisma/client";
import type { Product } from "@/interfaces";

type ProductWithRelations = Prisma.ProductGetPayload<{
  include: {
    images: { select: { url: true; id: true } };
    category: { select: { label: true } };
  };
}>;

// Prisma returns prices as Decimal, which can't be passed to client
// components, so they are converted at the boundary.
export const toProduct = (p: ProductWithRelations): Product => ({
  ...p,
  price: p.price.toNumber(),
  category: p.category.label,
  images: p.images,
});
