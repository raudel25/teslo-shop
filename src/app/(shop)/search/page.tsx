export const revalidate = 60;

import { getCategories } from "@/actions/category/getCategory";
import { searchProducts } from "@/actions/product/getProduct";
import { Pagination, ProductGrid, Spinner, Title } from "@/components";
import { redirect } from "next/navigation";
import { Searcher } from "./ui/Searcher";
import { SearchFilters } from "./ui/SearchFilters";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SearchPage(props: Props) {
  const searchParams = await props.searchParams;
  const [response, categories] = await Promise.all([
    searchProducts(searchParams),
    getCategories(),
  ]);
  if (!response.ok) {
    redirect("/");
  }

  const { data, total, count, filters } = response.value!;
  const t = await getTranslations("search");

  return (
    <div>
      <div className="flex justify-between items-start">
        <Title title={t("title")} subTitle={t("subtitle")} />
        <Suspense fallback={<Spinner />}>
          <Searcher />
        </Suspense>
      </div>
      <SearchFilters filters={filters} categories={categories.value ?? []} />
      <p className="mb-5 text-sm text-muted-foreground">
        {t("count", { count: count ?? 0 })}
      </p>
      <ProductGrid products={data} />
      <Pagination totalPages={total} />
    </div>
  );
}
