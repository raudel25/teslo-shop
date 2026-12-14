export const revalidate = 60;

import { getCategoryBySlug } from "@/actions/category/getCategory";
import { getPaginatedProducts } from "@/actions/product/getProduct";
import { Pagination, ProductGrid, Title } from "@/components";
import { isNumber } from "@/utils";
import { notFound, redirect } from "next/navigation";

interface Props {
  params: Promise<{
    slug: string;
  }>;
  searchParams: Promise<{ page?: string }>;
}

export default async function CategoryPage(props: Props) {
  const { slug } = await props.params;
  const searchParams = await props.searchParams;
  const page = isNumber(searchParams.page) ? parseInt(searchParams.page!) : 1;

  const responseCategory = await getCategoryBySlug(slug);
  if (!responseCategory.ok) notFound();

  const responseProducts = await getPaginatedProducts(
    { page: page },
    { category: slug }
  );
  if (!responseProducts.ok || responseProducts.value!.data.length === 0) {
    redirect("/");
  }

  return (
    <div>
      <Title
        title={responseCategory.value!.title}
        subTitle={responseCategory.value!.subTitle ?? undefined}
      />
      <ProductGrid products={responseProducts.value!.data} />
      <Pagination totalPages={responseProducts.value!.total} />
    </div>
  );
}
