import { OrderStatus } from "@/interfaces";
import clsx from "clsx";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Awaiting payment",
  paid: "Paid",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

interface Props {
  status: OrderStatus;
}

export const OrderStatusBadge = ({ status }: Props) => (
  <span
    className={clsx("rounded-full px-3 py-1 text-xs font-bold text-white", {
      "bg-amber-500": status === "pending",
      "bg-green-700": status === "paid" || status === "delivered",
      "bg-blue-600": status === "shipped",
      "bg-gray-500": status === "cancelled" || status === "refunded",
    })}
  >
    {ORDER_STATUS_LABELS[status]}
  </span>
);
