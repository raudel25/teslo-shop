import { TAX_PERCENT } from "@/conf/order";
import { CartProduct } from "@/interfaces";
import { currencyFormat, getOrderTotals } from "@/utils";

interface Props {
  products: CartProduct[];
  // Existing orders keep the rate they were created with.
  taxPercent?: number;
}

export const OrderSummary = ({ products, taxPercent = TAX_PERCENT }: Props) => {
  const articles = products.reduce((total, item) => item.quantity + total, 0);
  const { subtotalCents, taxCents, totalCents } = getOrderTotals(
    products,
    taxPercent
  );

  return (
    <div>
      <h2 className="text-2xl mb-2">Order summary</h2>

      <div className="grid grid-cols-2">
        <span>No. Products</span>
        <span className="text-right">
          {articles} {articles === 1 ? "article" : "articles"}
        </span>

        <span>Subtotal</span>
        <span className="text-right">{currencyFormat(subtotalCents / 100)}</span>

        <span>Taxes ({taxPercent}%)</span>
        <span className="text-right">{currencyFormat(taxCents / 100)}</span>

        <span className="mt-5 text-2xl">Total:</span>
        <span className="mt-5 text-2xl text-right">
          {currencyFormat(totalCents / 100)}
        </span>
      </div>
    </div>
  );
};
