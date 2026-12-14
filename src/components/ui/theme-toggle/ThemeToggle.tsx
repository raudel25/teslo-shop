"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { IoMoonOutline, IoSunnyOutline } from "react-icons/io5";
import { useTranslations } from "next-intl";

const subscribe = () => () => {};

// Switches between light and dark. Until the user picks one, the theme
// follows the system.
export const ThemeToggle = () => {
  const { resolvedTheme, setTheme } = useTheme();
  const t = useTranslations("nav");
  // The theme is only known in the browser: render a placeholder of the same
  // size on the server to avoid a hydration mismatch.
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );

  if (!mounted) return <span className="mx-2 inline-block h-5 w-5" />;

  const dark = resolvedTheme === "dark";
  const label = dark ? t("lightMode") : t("darkMode");

  return (
    <button
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className="mx-2"
    >
      {dark ? (
        <IoSunnyOutline className="h-5 w-5" />
      ) : (
        <IoMoonOutline className="h-5 w-5" />
      )}
    </button>
  );
};
