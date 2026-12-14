import { OrderStatus } from "@/interfaces";
import clsx from "clsx";
import { useTranslations } from "next-intl";

interface Props {
  status: OrderStatus;
}

export const OrderStatusBadge = ({ status }: Props) => {
  const t = useTranslations("orderStatus");

  return (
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
      {t(status)}
    </span>
  );
};
