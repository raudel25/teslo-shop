export const revalidate = 0;

import { getOrders } from "@/actions/order/getOrder";
import { Pagination, Title } from "@/components";
import { OrdersTable } from "@/components/order/table/OrdersTable";
import { isNumber } from "@/utils";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

interface Props {
  searchParams: Promise<{ page?: string }>;
}

export default async function AdminOrdersPage(props: Props) {
  const searchParams = await props.searchParams;
  const page = isNumber(searchParams.page) ? parseInt(searchParams.page!) : 1;

  const response = await getOrders({ page });
  // A session whose user no longer exists (e.g. after `yarn seed`) passes the
  // proxy, which only reads the JWT, but fails the action.
  if (!response.ok) redirect("/auth/login");
  const { data: orders, total } = response.value!;
  const t = await getTranslations("orders");

  return (
    <>
      <Title title={t("allTitle")} />

      <OrdersTable orders={orders} isAdmin={true} />

      <Pagination totalPages={total} />
    </>
  );
}
