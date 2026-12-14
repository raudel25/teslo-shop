import { ProductImage } from "@/components";
import { CartProduct } from "@/interfaces";
import { useFormatter, useTranslations } from "next-intl";

interface Props {
  p: CartProduct;
}

export const ProductInOrder = ({ p }: Props) => {
  const t = useTranslations("orderSummary");
  const format = useFormatter();

  return (
    <div className="flex mb-5">
      <ProductImage
        src={p.image}
        alt={p.title}
        width={100}
        height={100}
        className="mr-5 rounded"
        style={{ width: "100px", height: "100px" }}
      />
      <div>
        <span>
          {p.size} - {p.title}
        </span>
        <p>
          {format.number(p.price, "currency")} x {p.quantity}
        </p>
        <p className="font-bold">
          {t("lineSubtotal", {
            amount: format.number(
              (Math.round(p.price * 100) * p.quantity) / 100,
              "currency"
            ),
          })}
        </p>
      </div>
    </div>
  );
};
