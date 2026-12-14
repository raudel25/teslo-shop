import Link from "next/link";
import { IoCartOutline } from "react-icons/io5";
import { useTranslations } from "next-intl";

export default function EmptyPage() {
  const t = useTranslations("cart");

  return (
    <div className="flex items-center justify-center h-full">
      <IoCartOutline size={80} className="mx-5" />
      <div className="flex flex-col items-center">
        <h1 className="text-xl font-semibold">{t("empty")}</h1>
        <Link href="/" className="text-accent mt-2 text-4xl">
          {t("comeBack")}
        </Link>
      </div>
    </div>
  );
}
