import { Order } from "@/interfaces";
import Link from "next/link";
import { OrderStatusBadge } from "../status/OrderStatusBadge";

interface Props {
  orders: Order[];
  isAdmin: boolean;
}

export const OrdersTable = ({ orders, isAdmin }: Props) => {
  return (
    <div className="mb-10">
      <table className="min-w-full">
        <thead className="bg-muted border-b">
          <tr>
            <th
              scope="col"
              className="text-sm font-medium text-foreground px-6 py-4 text-left"
            >
              #ID
            </th>
            <th
              scope="col"
              className="text-sm font-medium text-foreground px-6 py-4 text-left"
            >
              Full name
            </th>
            <th
              scope="col"
              className="text-sm font-medium text-foreground px-6 py-4 text-left"
            >
              State
            </th>
            <th
              scope="col"
              className="text-sm font-medium text-foreground px-6 py-4 text-left"
            >
              Options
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
                  See order
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
