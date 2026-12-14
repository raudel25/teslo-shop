export const revalidate = 60;

import { getPaginatedProducts } from "@/actions/product/getProduct";
import { Pagination, ProductGrid, Title } from "@/components";
import { isNumber } from "@/utils";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

interface Props {
  searchParams: Promise<{ page?: string }>;
}

export default async function Home(props: Props) {
  const searchParams = await props.searchParams;
  const t = await getTranslations("home");
  const page = isNumber(searchParams.page) ? parseInt(searchParams.page!) : 1;

  const response = await getPaginatedProducts({ page: page }, {});
  if (!response.ok || response.value!.data.length === 0) {
    redirect("/");
  }

  return (
    <div>
      <Title title={t("title")} subTitle={t("subtitle")} />
      <ProductGrid products={response.value!.data} />
      <Pagination totalPages={response.value!.total} />
    </div>
  );
}
