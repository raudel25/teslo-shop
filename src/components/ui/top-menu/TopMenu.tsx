"use client";

import { titleFont } from "@/conf/fonts";
import { Category } from "@/interfaces";
import { cartStore, uiStore } from "@/store";
import Link from "next/link";
import { ThemeToggle } from "../theme-toggle/ThemeToggle";
import { IoCartOutline, IoSearchOutline } from "react-icons/io5";
import { useTranslations } from "next-intl";
import { LocaleSwitcher } from "../locale-switcher/LocaleSwitcher";

interface Props {
  categories: Category[];
}

export const TopMenu = ({ categories }: Props) => {
  const { openSideMenu } = uiStore();
  const { products } = cartStore();
  const t = useTranslations("nav");
  const getTotalItems = () =>
    products.reduce((total, item) => total + item.quantity, 0);

  return (
    <nav className="flex px-5 justify-between items-center w-full">
      <Link href={"/"}>
        <span className={`${titleFont.className} antialiased font-bold`}>
          Teslo
        </span>
        <span> | Shop</span>
      </Link>

      <div className="hidden sm:block">
        {categories
          .filter((c) => c.isMain)
          .map((c, idx) => (
            <Link
              key={idx}
              className="m-2 p-2 rounded-md transition-all hover:bg-muted"
              href={`/category/${c.slug}`}
            >
              {c.label}
            </Link>
          ))}
      </div>

      <div className="flex items-center">
        <LocaleSwitcher />
        <ThemeToggle />

        <Link href="/search" className="mx-2" aria-label={t("search")}>
          <IoSearchOutline className="w-5 h-5" />
        </Link>

        <Link
          href={getTotalItems() === 0 ? "/empty" : "/cart"}
          className="mx-2"
        >
          <div className="relative">
            {getTotalItems() !== 0 && (
              <span className="absolute text-xs rounded-full px-1 font-bold -top-2 -right-2 bg-accent text-white">
                {getTotalItems()}
              </span>
            )}
            <IoCartOutline className="h-5 w-5" />
          </div>
        </Link>
        <button
          className="p-2 m-2 rounded-md transition-all hover:bg-muted"
          onClick={openSideMenu}
        >
          {t("menu")}
        </button>
      </div>
    </nav>
  );
};
