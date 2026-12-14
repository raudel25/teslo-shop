"use client";

import { ProductImage, QuantitySelector } from "@/components";
import { CartProduct } from "@/interfaces";
import { cartStore } from "@/store";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useFormatter, useTranslations } from "next-intl";

const subscribe = () => () => {};

export const ProductsInCart = () => {
  const { products, updateProduct, removeProduct } = cartStore();
  // The cart is persisted in the browser: it's only known once mounted.
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const router = useRouter();
  const t = useTranslations("cart");
  const format = useFormatter();

  const updateProductQuantity = (quantity: number, product: CartProduct) =>
    updateProduct({ ...product, quantity: quantity });

  useEffect(() => {
    if (mounted && products.length === 0) router.replace("/empty");
  }, [mounted, products, router]);

  return (
    <>
      {products.map((p, idx) => (
        <div className="flex mb-5" key={idx}>
          <ProductImage
            src={p.image}
            alt={p.title}
            width={100}
            height={100}
            className="mr-5 rounded"
            style={{ width: "100px", height: "100px" }}
          />
          <div>
            <Link
              href={`/product/${p.slug}`}
              className="hover:underline cursor-pointer"
            >
              {p.size} - {p.title}
            </Link>
            <p className="mb-1">{format.number(p.price, "currency")}</p>
            <QuantitySelector
              quantity={p.quantity}
              maxQuantity={p.inStock}
              onChange={(quantity: number) => {
                updateProductQuantity(quantity, p);
              }}
            />
            <button
              className="mt-3 underline"
              onClick={() => removeProduct(p.id, p.size)}
            >
              {t("remove")}
            </button>
          </div>
        </div>
      ))}
    </>
  );
};
