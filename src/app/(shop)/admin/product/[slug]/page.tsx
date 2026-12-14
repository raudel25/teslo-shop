import { Title } from "@/components";
import { redirect } from "next/navigation";
import { ProductForm } from "./ui/ProductForm";
import { getProductBySlug } from "@/actions/product/getProduct";
import { getCategories } from "@/actions/category/getCategory";
import { getTranslations } from "next-intl/server";

interface Props {
  params: {
    slug: string;
  };
}

export default async function AdminProductPage({ params }: Props) {
  const { slug } = params;

  const responseProduct = await getProductBySlug(slug);
  const responseCategories = await getCategories();

  if (!responseProduct.ok && slug !== "new") {
    redirect("/admin/products");
  }

  const t = await getTranslations("admin.products");
  const title = slug === "new" ? t("new") : t("edit");

  return (
    <>
      <Title title={title} />

      <ProductForm
        product={responseProduct.value ?? {}}
        categories={responseCategories.value ?? []}
      />
    </>
  );
}
