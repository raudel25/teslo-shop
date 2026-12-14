import { getCountries } from "@/actions/address/getCountries";
import { getOrder } from "@/actions/order/getOrder";
import { OrderPage } from "@/components";
import { notFound } from "next/navigation";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminOrderPage(props: Props) {
  const { id } = await props.params;

  const response = await getOrder(id);
  const { value: countries } = await getCountries();

  if (!response.ok) notFound();

  return (
    <OrderPage
      order={response.value!}
      id={id}
      countries={countries ?? []}
      isAdmin={true}
    />
  );
}
