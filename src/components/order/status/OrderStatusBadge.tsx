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
    // Tinted background and text of the same color: readable in both themes.
    className={clsx("rounded-full px-3 py-1 text-xs font-bold", {
      "bg-warning/15 text-warning": status === "pending",
      "bg-success/15 text-success": status === "paid" || status === "delivered",
      "bg-accent/15 text-accent": status === "shipped",
      "bg-muted text-muted-foreground":
        status === "cancelled" || status === "refunded",
    })}
  >
    {ORDER_STATUS_LABELS[status]}
  </span>
);
