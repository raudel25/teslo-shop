import { Order } from "@/interfaces";
import Link from "next/link";
import { OrderStatusBadge } from "../status/OrderStatusBadge";
import { useTranslations } from "next-intl";

interface Props {
  orders: Order[];
  isAdmin: boolean;
}

export const OrdersTable = ({ orders, isAdmin }: Props) => {
  const t = useTranslations("orders");

  return (
    <div className="mb-10">
      <table className="min-w-full">
        <thead className="bg-muted border-b">
          <tr>
            <th
              scope="col"
              className="text-sm font-medium text-foreground px-6 py-4 text-left"
            >
              {t("id")}
            </th>
            <th
              scope="col"
              className="text-sm font-medium text-foreground px-6 py-4 text-left"
            >
              {t("fullName")}
            </th>
            <th
              scope="col"
              className="text-sm font-medium text-foreground px-6 py-4 text-left"
            >
              {t("status")}
            </th>
            <th
              scope="col"
              className="text-sm font-medium text-foreground px-6 py-4 text-left"
            >
              {t("options")}
            </th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr
              key={order.id}
              className="bg-surface border-b transition duration-300 ease-in-out hover:bg-muted"
            >
              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-foreground">
                {order.id.split("-").at(-1)}
              </td>
              <td className="text-sm text-foreground font-light px-6 py-4 whitespace-nowrap">
                {order.deliveryAddress?.firstName}{" "}
                {order.deliveryAddress?.lastName}
              </td>
              <td className="flex items-center text-sm  text-foreground font-light px-6 py-4 whitespace-nowrap">
                <OrderStatusBadge status={order.status} />
              </td>
              <td className="text-sm text-foreground font-light px-6 ">
                <Link
                  href={
                    isAdmin
                      ? `/admin/orders/${order.id}`
                      : `/orders/${order.id}`
                  }
                  className="hover:underline"
                >
                  {t("see")}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
