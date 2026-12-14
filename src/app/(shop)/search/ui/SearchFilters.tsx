import { SIZES } from "@/conf/sizes";
import { Category } from "@/interfaces";
import { SORTS, type SearchFilters as Filters } from "@/lib/search";
import Link from "next/link";

interface Props {
  filters: Filters;
  categories: Category[];
}

const field = "p-2 border rounded-md bg-surface";

// A plain GET form: it works without JavaScript and the URL of the results
// can be shared. Applying filters starts again from the first page.
export const SearchFilters = ({ filters, categories }: Props) => (
  <form
    action="/search"
    className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 items-end mb-8"
  >
    <input type="hidden" name="query" value={filters.query} />

    <label className="flex flex-col text-sm">
      Category
      <select name="category" defaultValue={filters.category ?? ""} className={`${field} select`}>
        <option value="">All</option>
        {categories.map((c) => (
          <option key={c.id} value={c.slug}>
            {c.label}
          </option>
        ))}
      </select>
    </label>

    <label className="flex flex-col text-sm">
      Size in stock
      <select name="size" defaultValue={filters.size ?? ""} className={`${field} select`}>
        <option value="">Any</option>
        {SIZES.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>
    </label>

    <label className="flex flex-col text-sm">
      Min price
      <input
        type="number"
        name="minPrice"
        min={0}
        step="any"
        defaultValue={filters.minPrice ?? ""}
        className={field}
      />
    </label>

    <label className="flex flex-col text-sm">
      Max price
      <input
        type="number"
        name="maxPrice"
        min={0}
        step="any"
        defaultValue={filters.maxPrice ?? ""}
        className={field}
      />
    </label>

    <label className="flex flex-col text-sm">
      Sort by
      <select name="sort" defaultValue={filters.sort} className={`${field} select`}>
        {Object.entries(SORTS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>

    <label className="flex items-center gap-2 text-sm pb-2">
      <input
        type="checkbox"
        name="inStock"
        value="1"
        defaultChecked={filters.inStock}
      />
      In stock only
    </label>

    <div className="flex items-center gap-3">
      <button className="btn-primary">Apply</button>
      <Link
        href={filters.query ? `/search?query=${encodeURIComponent(filters.query)}` : "/search"}
        className="text-sm hover:underline"
      >
        Clear
      </Link>
    </div>
  </form>
);
