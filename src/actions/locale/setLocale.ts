"use server";

import { LOCALE_COOKIE, isLocale } from "@/i18n/config";
import { cookies } from "next/headers";

export async function setLocale(locale: string) {
  if (!isLocale(locale)) return;

  (await cookies()).set(LOCALE_COOKIE, locale, {
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    path: "/",
  });
}
