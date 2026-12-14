"use client";

import { QuantitySelector, SizeSelector } from "@/components";
import { Product, Size } from "@/interfaces";
import { cartStore } from "@/store";
import { useState } from "react";
import { useTranslations } from "next-intl";

interface Props {
  product: Product;
}

const LOW_STOCK = 3;

export const AddToCart = ({ product }: Props) => {
  const firstAvailable = product.variants.find((v) => v.stock > 0)?.size;

  const [size, setSize] = useState<Size | undefined>(firstAvailable);
  const [quantity, setQuantity] = useState<number>(1);
  const { addProduct } = cartStore();
  const t = useTranslations("product");

  const stock = product.variants.find((v) => v.size === size)?.stock ?? 0;

  if (!firstAvailable)
    return <p className="my-5 text-lg font-bold text-danger">{t("soldOut")}</p>;

  const onSizeChange = (newSize: Size) => {
    setSize(newSize);
    setQuantity(1);
  };

  const addProductFunc = () => {
    addProduct({
      id: product.id,
      slug: product.slug,
      quantity: quantity,
      size: size!,
      price: product.price,
      title: product.title,
      image: product.images.at(0)?.url,
      inStock: stock,
    });
    setQuantity(1);
  };

  return (
    <>
      <SizeSelector
        onChange={onSizeChange}
        variants={product.variants}
        selectedSize={size}
      />

      <p
        className={stock <= LOW_STOCK ? "mb-3 text-sm text-danger" : "mb-3 text-sm"}
      >
        {stock <= LOW_STOCK
          ? t("onlyLeft", { count: stock })
          : t("inStock", { count: stock })}
      </p>

      <QuantitySelector
        quantity={quantity}
        maxQuantity={stock}
        onChange={(quantity: number) => setQuantity(quantity)}
      />

      <button className="btn-primary my-5" onClick={addProductFunc}>
        {t("addToCart")}
      </button>
    </>
  );
};
