import Link from "next/link";
import { ProductsInCart } from "./ui/ProductsInCart";
import { Title } from "@/components";
import { OrderSummaryInCart } from "./ui/OrderSummaryInCart";
import { useTranslations } from "next-intl";

export default function CartPage() {
  const t = useTranslations("cart");

  return (
    <div className="flex justify-center items-center mb-72">
      <div className="flex flex-col w-[1000px]">
        <Title title={t("title")} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-10">
          <div className="flex flex-col mt-5">
            <span className="text-xl">{t("addMore")}</span>
            <Link className="underline mb-5" href="/">
              {t("continueShopping")}
            </Link>

            <ProductsInCart />
          </div>

          <div className="bg-surface rounded-xl shadow-xl p-7 h-fit">
            <OrderSummaryInCart />
            <div className="mt-5 mb-2 w-full">
              <Link
                className="flex btn-primary justify-center"
                href="/checkout/address"
              >
                {t("checkout")}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
