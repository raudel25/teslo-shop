export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

// Set by the language switcher; without it, the browser's language decides.
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const isLocale = (value: unknown): value is Locale =>
  LOCALES.includes(value as Locale);

// Formats of numbers and dates for each locale (Intl).
export const INTL_LOCALES: Record<Locale, string> = {
  en: "en-US",
  es: "es-ES",
};

// Dates are shown, and sales grouped by day, in the store's time zone.
export const TIME_ZONE = "America/Mexico_City";

// Named formats: format.number(price, "currency"), format.dateTime(d, "long").
export const FORMATS = {
  number: {
    currency: { style: "currency", currency: "USD" },
  },
  dateTime: {
    long: { dateStyle: "medium", timeStyle: "short" },
    day: { day: "numeric", month: "short" },
  },
} as const;
