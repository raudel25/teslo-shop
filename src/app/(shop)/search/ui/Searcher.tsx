"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { IoSearchOutline } from "react-icons/io5";
import { useTranslations } from "next-intl";

export const Searcher = () => {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState<string>(searchParams.get("query") ?? "");
  const router = useRouter();
  const t = useTranslations("search");

  const pathname = usePathname();

  const handleSearch = () => {
    // Keeps the filters, starts again from the first page.
    const params = new URLSearchParams(searchParams);
    if (search.trim().length !== 0) params.set("query", search.trim());
    else params.delete("query");
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="mt-8 relative">
      <button onClick={handleSearch}>
        <IoSearchOutline className="absolute top-2 left-2" size={20} />
      </button>
      <input
        onKeyDown={(e) => {
          if (e.key === "Enter") handleSearch();
        }}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        type="text"
        placeholder={t("placeholder")}
        className="w-full bg-surface rounded pl-10 py-1 pr-10 border-b-2 text-lg border-border focus:outline-none focus:border-accent "
      />
    </div>
  );
};
