"use client";

import { ProductImage } from "@/components";
import { Product } from "@/interfaces";
import Link from "next/link";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";

interface Props {
  product: Product;
}

export const ProductGridItem = ({ product }: Props) => {
  const [displayImage, setDisplayImage] = useState(product.images.at(0)?.url);
  const soldOut = product.variants.every((v) => v.stock === 0);
  const t = useTranslations("product");
  const format = useFormatter();

  return (
    <div className="rounded-md overflow-hidden fade-in">
      <Link href={`/product/${product.slug}`}>
        <ProductImage
          src={displayImage}
          alt={product.title}
          className="w-full object-cover rounded"
          width={500}
          height={500}
          onMouseEnter={() => setDisplayImage(product.images.at(1)?.url)}
          onMouseLeave={() => setDisplayImage(product.images.at(0)?.url)}
        />
      </Link>
      <div className="p-4 flex flex-col">
        <Link href={`/product/${product.slug}`} className="hover:text-accent">
          {product.title}
        </Link>
        <span className="font-bold">{format.number(product.price, "currency")}</span>
        {soldOut && (
          <span className="text-sm font-bold text-danger">{t("soldOut")}</span>
        )}
      </div>
    </div>
  );
};
