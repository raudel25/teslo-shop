export const revalidate = 0;

import { getCategories } from "@/actions/category/getCategory";
import { Title } from "@/components";

import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function AdminCategoriesPage() {
  const response = await getCategories();
  const t = await getTranslations("admin.categories");
  const categories = response.value ?? [];

  return (
    <>
      <Title title={t("title")} />

      <div className="flex justify-end mb-5">
        <Link href="/admin/category/new" className="btn-primary">
          {t("new")}
        </Link>
      </div>

      <div className="mb-10">
        <table className="min-w-full">
          <thead className="bg-muted border-b">
            <tr>
              <th
                scope="col"
                className="text-sm font-medium text-foreground px-6 py-4 text-left"
              >
                {t("name")}
              </th>
              <th
                scope="col"
                className="text-sm font-medium text-foreground px-6 py-4 text-left"
              >
                {t("subtitle")}
              </th>
              <th
                scope="col"
                className="text-sm font-medium text-foreground px-6 py-4 text-left"
              >
                {t("label")}
              </th>
              <th
                scope="col"
                className="text-sm font-medium text-foreground px-6 py-4 text-left"
              >
                {t("type")}
              </th>
            </tr>
          </thead>
          <tbody>
            {categories.map((category) => (
              <tr
                key={category.id}
                className="bg-surface border-b transition duration-300 ease-in-out hover:bg-muted"
              >
                <td className="text-sm text-foreground font-light px-6 py-4 whitespace-nowrap">
                  <Link
                    href={`/admin/category/${category.slug}`}
                    className="hover:underline"
                  >
                    {category.title}
                  </Link>
                </td>
                <td className="text-sm font-light  text-foreground px-6 py-4 whitespace-nowrap">
                  {category.subTitle ?? "-"}
                </td>

                <td className="text-sm text-foreground font-light px-6 py-4 whitespace-nowrap">
                  {category.label}
                </td>

                <td className="text-sm text-foreground font-bold px-6 py-4 whitespace-nowrap">
                  {category.isMain ? t("main") : t("secondary")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
