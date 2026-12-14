import { MobileSlideshow, Slideshow } from "@/components";
import { titleFont } from "@/conf/fonts";
import { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import { AddToCart } from "./ui/AddToCart";
import { getProductBySlug } from "@/actions/product/getProduct";
import { getFormatter, getTranslations } from "next-intl/server";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata(
  props: Props,
  parent: ResolvingMetadata
): Promise<Metadata> {
  const params = await props.params;
  const response = await getProductBySlug(params.slug);
  const t = await getTranslations("product");

  return {
    title: response.value?.title ?? t("notFound"),
    description: response.value?.description ?? "",
    openGraph: {
      title: response.value?.title ?? t("notFound"),
      description: response.value?.description ?? "",
      images: [],
    },
  };
}

export default async function ProductPage(props: Props) {
  const { slug } = await props.params;
  const response = await getProductBySlug(slug);

  if (!response.ok) notFound();

  const product = response.value!;
  const [t, format] = await Promise.all([
    getTranslations("product"),
    getFormatter(),
  ]);

  return (
    <div className="mt-5 mb-20 grid grid-cols-1 md:grid-cols-3 gap-3">
      <div className="col-span-1 md:col-span-2">
        <Slideshow
          images={product.images.map((img) => img.url)}
          title={product.title}
          className="hidden md:block"
        />
        <MobileSlideshow
          className="block md:hidden"
          images={product.images.map((img) => img.url)}
          title={product.title}
        />
      </div>
      <div className="col-span-1 md:px-5">
        <h1 className={`${titleFont.className} antialiased font-bold text-xl`}>
          {product.title}
        </h1>
        <p className="text-lg mb-5">{format.number(product.price, "currency")}</p>

        <AddToCart product={product} />

        <h3 className="font-bold text-sm">{t("description")}</h3>
        <p className="font-light">{product.description}</p>
      </div>
    </div>
  );
}
