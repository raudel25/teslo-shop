import { z } from "zod";
import { SIZES } from "@/conf/sizes";

export const SORTS = {
  relevance: "Relevance",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
} as const;

// Forms send empty fields as "", which means "no filter".
const optional = <T extends z.ZodTypeAny>(schema: T) =>
  z
    .preprocess((v) => (v === "" ? undefined : v), schema.optional())
    .catch(undefined);

const price = optional(z.coerce.number().min(0).max(1_000_000));

// Filters of the search page, from its URL. A value that doesn't parse is
// ignored instead of failing the page, since anyone can edit the URL.
export const searchFiltersSchema = z.object({
  query: z.string().trim().max(100).catch(""),
  category: optional(z.string().max(255)),
  // Only products with stock in this size.
  size: optional(z.enum(SIZES)),
  minPrice: price,
  maxPrice: price,
  inStock: z
    .literal("1")
    .optional()
    .transform((v) => v === "1")
    .catch(false),
  sort: z
    .enum(Object.keys(SORTS) as [keyof typeof SORTS, ...(keyof typeof SORTS)[]])
    .catch("relevance"),
  page: z.coerce.number().int().min(1).catch(1),
});

export type SearchFilters = z.infer<typeof searchFiltersSchema>;

// How similar the query must be to a word of the title (pg_trgm
// word_similarity, 0 to 1) to match it with typos: "jaket" is 0.44 to
// "Jacket", unrelated titles are below 0.2.
export const TYPO_THRESHOLD = 0.4;
