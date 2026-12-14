import { Address, Country } from "@/interfaces";
import { useTranslations } from "next-intl";

interface Props {
  countries: Country[];
  address:Address
}

export const DeliveryAddressSummary = ({ countries, address }: Props) => {
  const t = useTranslations("address");

  return (
    <div>
      <h2 className="text-2xl mb-2">{t("delivery")}</h2>

      <div className="mb-10">
        <p className="text-xl">
          {address.firstName} {address.lastName}
        </p>
        <p>{address.address}</p>
        <p>{address.address2}</p>
        <p>
          {address.city},{" "}
          {countries.find((c) => c.id == address.countryId)?.code}
        </p>
        <p>{t("postalCodeShort", { code: address.postalCode })}</p>
      </div>
    </div>
  );
};
