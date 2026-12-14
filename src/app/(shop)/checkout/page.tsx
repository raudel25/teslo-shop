import { Title } from "@/components";
import Link from "next/link";
import { ProductsInCheckout } from "./ui/ProductsInCheckout";
import { getCountries } from "@/actions/address/getCountries";
import { CheckoutClient } from "./ui/CheckoutClient";
import { getTranslations } from "next-intl/server";

export default async function CheckoutPage() {
  const { value: countries } = await getCountries();
  const t = await getTranslations("checkout");

  return (
    <div className="flex justify-center items-center mb-72">
      <div className="flex flex-col w-[1000px]">
        <Title title={t("title")} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-10">
          <div className="flex flex-col mt-5">
            <span className="text-xl">{t("addMore")}</span>
            <Link className="underline mb-5" href="/">
              {t("editCart")}
            </Link>

            <ProductsInCheckout />
          </div>

          <div className="bg-surface rounded-xl shadow-xl p-7 h-fit">
            <CheckoutClient countries={countries ?? []} />
          </div>
        </div>
      </div>
    </div>
  );
}
