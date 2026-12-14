"use client";

import { setLocale } from "@/actions/locale/setLocale";
import { LOCALES } from "@/i18n/config";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

// Cycles through the languages. The choice is saved in a cookie and the
// page is rendered again on the server in the new language.
export const LocaleSwitcher = () => {
  const locale = useLocale();
  const t = useTranslations("nav");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const next = LOCALES[(LOCALES.indexOf(locale as never) + 1) % LOCALES.length];

  return (
    <button
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await setLocale(next);
          router.refresh();
        })
      }
      aria-label={t("language")}
      title={t("language")}
      className="mx-2 text-sm font-bold uppercase"
    >
      {next}
    </button>
  );
};
