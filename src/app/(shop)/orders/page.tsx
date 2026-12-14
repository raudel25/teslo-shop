export const revalidate = 0;

import { getOrdersByUser } from "@/actions/order/getOrder";
import { Pagination, Title } from "@/components";
import { OrdersTable } from "@/components/order/table/OrdersTable";
import { isNumber } from "@/utils";
import { getTranslations } from "next-intl/server";

interface Props {
  searchParams: { page?: string };
}

export default async function OrdersPage({ searchParams }: Props) {
  const page = isNumber(searchParams.page) ? parseInt(searchParams.page!) : 1;

  const response = await getOrdersByUser({ page });
  const orders = response.value?.data ?? [];
  const t = await getTranslations("orders");

  return (
    <>
      <Title title={t("title")} />

      <OrdersTable orders={orders} isAdmin={false} />

      <Pagination totalPages={response.value!.total} />
    </>
  );
}
