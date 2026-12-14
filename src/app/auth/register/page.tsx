import { titleFont } from "@/conf/fonts";
import { RegisterForm } from "./ui/RegisterForm";
import { useTranslations } from "next-intl";

export default function NewAccountPage() {
  const t = useTranslations("auth");

  return (
    <div className="flex flex-col min-h-screen pt-32 sm:pt-52">
      <h1 className={`${titleFont.className} text-4xl mb-5`}>{t("newAccount")}</h1>

      <RegisterForm />
    </div>
  );
}
