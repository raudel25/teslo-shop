import { TAX_PERCENT } from "@/conf/order";
import { CartProduct } from "@/interfaces";
import { getOrderTotals } from "@/utils";
import { useFormatter, useTranslations } from "next-intl";

interface Props {
  products: CartProduct[];
  // Existing orders keep the rate they were created with.
  taxPercent?: number;
}

export const OrderSummary = ({ products, taxPercent = TAX_PERCENT }: Props) => {
  const t = useTranslations("orderSummary");
  const format = useFormatter();
  const money = (cents: number) => format.number(cents / 100, "currency");
  const articles = products.reduce((total, item) => item.quantity + total, 0);
  const { subtotalCents, taxCents, totalCents } = getOrderTotals(
    products,
    taxPercent
  );

  return (
    <div>
      <h2 className="text-2xl mb-2">{t("title")}</h2>

      <div className="grid grid-cols-2">
        <span>{t("products")}</span>
        <span className="text-right">
          {t("articles", { count: articles })}
        </span>

        <span>{t("subtotal")}</span>
        <span className="text-right">{money(subtotalCents)}</span>

        <span>{t("taxes", { percent: taxPercent })}</span>
        <span className="text-right">{money(taxCents)}</span>

        <span className="mt-5 text-2xl">{t("total")}</span>
        <span className="mt-5 text-2xl text-right">
          {money(totalCents)}
        </span>
      </div>
    </div>
  );
};
