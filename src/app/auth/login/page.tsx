import { titleFont } from "@/conf/fonts";
import { LoginForm } from "./ui/LoginForm";
import { Suspense } from "react";
import { Spinner } from "@/components";
import { useTranslations } from "next-intl";

export default function LoginPage() {
  const t = useTranslations("auth");

  return (
    <div className="flex flex-col min-h-screen pt-32 sm:pt-52">
      <h1 className={`${titleFont.className} text-4xl mb-5`}>{t("login")}</h1>

      <Suspense fallback={<Spinner />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
