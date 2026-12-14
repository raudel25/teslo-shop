import { getCountries } from "@/actions/address/getCountries";
import { AddressForm } from "./ui/AddressForm";

import { auth } from "@/auth.config";
import { Title } from "@/components";
import { getAddress } from "@/actions/address/getAddress";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

export default async function AddressPage() {
  const { value: countries } = await getCountries();

  const session = await auth();

  if (!session?.user) {
    redirect("/auth/login");
  }

  const userAddress = (await getAddress()).value;
  const t = await getTranslations("address");

  return (
    <div className="flex flex-col sm:justify-center sm:items-center mb-72">
      <div className="w-full  xl:w-[1000px] flex flex-col justify-center text-left">
        <Title title={t("address")} subTitle={t("delivery")} />

        <AddressForm
          countries={countries ?? []}
          userStoredAddress={userAddress}
        />
      </div>
    </div>
  );
}
