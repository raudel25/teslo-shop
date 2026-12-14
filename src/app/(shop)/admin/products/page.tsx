export const revalidate = 0;

import { getPaginatedProducts } from "@/actions/product/getProduct";
import { Pagination, ProductImage, Title } from "@/components";
import { isNumber } from "@/utils";

import clsx from "clsx";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

interface Props {
  searchParams: Promise<{
    page?: string;
  }>;
}

export default async function AdminProductsPage(props: Props) {
  const searchParams = await props.searchParams;
  const page = isNumber(searchParams.page) ? parseInt(searchParams.page!) : 1;

  const response = await getPaginatedProducts({ page }, {});
  const [t, format] = await Promise.all([
    getTranslations("admin.products"),
    getFormatter(),
  ]);
  const products = response.value?.data ?? [];

  return (
    <>
      <Title title={t("title")} />

      <div className="flex justify-end mb-5">
        <Link href="/admin/product/new" className="btn-primary">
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
                {t("image")}
              </th>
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
                {t("price")}
              </th>
              <th
                scope="col"
                className="text-sm font-medium text-foreground px-6 py-4 text-left"
              >
                {t("category")}
              </th>
              <th
                scope="col"
                className="text-sm font-medium text-foreground px-6 py-4 text-left"
              >
                {t("stockBySize")}
              </th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr
                key={product.id}
                className="bg-surface border-b transition duration-300 ease-in-out hover:bg-muted"
              >
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-foreground">
                  <Link href={`/product/${product.slug}`}>
                    <ProductImage
                      src={product.images.at(0)?.url}
                      width={80}
                      height={80}
                      alt={product.title}
                      className="w-20 h-20 object-cover rounded"
                    />
                  </Link>
                </td>
                <td className="text-sm text-foreground font-light px-6 py-4 whitespace-nowrap">
                  <Link
                    href={`/admin/product/${product.slug}`}
                    className="hover:underline"
                  >
                    {product.title}
                  </Link>
                </td>
                <td className="text-sm font-bold  text-foreground px-6 py-4 whitespace-nowrap">
                  {format.number(product.price, "currency")}
                </td>

                <td className="text-sm text-foreground font-light px-6 py-4 whitespace-nowrap">
                  {product.category}
                </td>

                <td className="text-sm text-foreground px-6 py-4 whitespace-nowrap">
                  {product.variants.map(({ size, stock }) => (
                    <span
                      key={size}
                      className={clsx("mr-3", { "text-danger": stock === 0 })}
                    >
                      {size} <b>{stock}</b>
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <Pagination totalPages={response.value!.total} />
      </div>
    </>
  );
}
