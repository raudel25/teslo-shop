import type { Size } from "@/interfaces";

// Same order as the Size enum in the Prisma schema. Kept here so client
// components don't import @prisma/client.
export const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"] as const satisfies readonly Size[];
