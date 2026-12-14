import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import {
  DEFAULT_LOCALE,
  FORMATS,
  LOCALE_COOKIE,
  LOCALES,
  TIME_ZONE,
  isLocale,
} from "./config";

// The first supported language of an Accept-Language header, by preference.
const fromAcceptLanguage = (header: string | null) =>
  header
    ?.split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.split("-")[0].toLowerCase(), q: q ? Number(q) : 1 };
    })
    .sort((a, b) => b.q - a.q)
    .map(({ lang }) => lang)
    .find((lang) => LOCALES.includes(lang as never));

// No locale in the URL: the cookie of the language switcher decides, then
// the browser's language.
export default getRequestConfig(async () => {
  const cookie = cookies().get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookie)
    ? cookie
    : fromAcceptLanguage(headers().get("accept-language")) ?? DEFAULT_LOCALE;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    timeZone: TIME_ZONE,
    formats: FORMATS,
  };
});
