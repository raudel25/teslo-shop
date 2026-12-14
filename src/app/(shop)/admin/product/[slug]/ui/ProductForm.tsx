"use client";

import { useForm, useWatch } from "react-hook-form";
import { Category, Product, Size } from "@/interfaces";
import { SIZES } from "@/conf/sizes";
import clsx from "clsx";
import { Modal, ProductImage, Spinner } from "@/components";
import {
  createOrUpdateProduct,
  deleteProductImage,
} from "@/actions/product/createOrUpdateProduct";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

interface Props {
  product: Partial<Product>;
  categories: Category[];
}

interface FormInputs {
  title: string;
  slug: string;
  description: string;
  price: number;
  // Sizes the product is offered in, and the stock of each one.
  sizes: Size[];
  stock: Partial<Record<Size, number>>;
  categoryId: string;

  images?: FileList;
}

export const ProductForm = ({ product, categories }: Props) => {
  const router = useRouter();
  const t = useTranslations("admin.productForm");

  const [loading, setLoading] = useState<boolean>(false);
  const [message, setMessage] = useState<{
    ok: boolean;
    message: string;
    action?: () => void;
  }>();

  const {
    handleSubmit,
    register,
    formState: { isValid },
    getValues,
    setValue,
    control,
  } = useForm<FormInputs>({
    defaultValues: {
      ...product,
      sizes: product.variants?.map((v) => v.size) ?? [],
      stock: Object.fromEntries(
        product.variants?.map((v) => [v.size, v.stock]) ?? []
      ),

      images: undefined,
    },
  });

  // Re-render when the offered sizes change.
  useWatch({ control, name: "sizes" });

  const onSizeChanged = (size: Size) => {
    const sizes = new Set(getValues("sizes"));
    sizes.has(size) ? sizes.delete(size) : sizes.add(size);
    setValue("sizes", Array.from(sizes));
  };

  const onSubmit = async (data: FormInputs) => {
    const formData = new FormData();

    const { images, ...productToSave } = data;

    if (product.id) {
      formData.append("id", product.id ?? "");
    }

    formData.append("title", productToSave.title);
    formData.append("slug", productToSave.slug);
    formData.append("description", productToSave.description);
    formData.append("price", productToSave.price.toString());
    formData.append(
      "variants",
      JSON.stringify(
        SIZES.filter((size) => productToSave.sizes.includes(size)).map(
          (size) => ({ size, stock: Number(productToSave.stock[size] ?? 0) })
        )
      )
    );
    formData.append("categoryId", productToSave.categoryId);

    if (images) {
      for (let i = 0; i < images.length; i++) {
        formData.append("images", images[i]);
      }
    }

    setLoading(true);
    const { ok, message, value } = await createOrUpdateProduct(formData);
    setLoading(false);

    if (!ok) {
      setMessage({ ok: false, message: message! });
      return;
    }

    setValue("images", undefined);
    setMessage({
      ok: true,
      message: t("saved"),
      action: () => router.replace(`/admin/product/${value?.slug}`),
    });
  };

  return (
    <>
      {loading && <Spinner />}
      {message && (
        <Modal
          isOpen={true}
          type={message.ok ? "success" : "error"}
          onClose={() => {
            setMessage(undefined);
            if (message.action) message.action();
          }}
          message={message.message}
        />
      )}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="grid mb-16 grid-cols-1 sm:grid-cols-2 gap-3"
      >
        {/* Textos */}
        <div className="w-full">
          <div className="flex flex-col mb-2">
            <span>{t("title")}</span>
            <input
              type="text"
              className="p-2 border rounded-md bg-muted"
              {...register("title", { required: true })}
            />
          </div>

          <div className="flex flex-col mb-2">
            <span>{t("slug")}</span>
            <input
              type="text"
              className="p-2 border rounded-md bg-muted"
              {...register("slug", { required: true })}
            />
          </div>

          <div className="flex flex-col mb-2">
            <span>{t("description")}</span>
            <textarea
              rows={5}
              className="p-2 border rounded-md bg-muted"
              {...register("description", { required: true })}
            ></textarea>
          </div>

          <div className="flex flex-col mb-2">
            <span>{t("price")}</span>
            <input
              type="number"
              className="p-2 border rounded-md bg-muted"
              {...register("price", { required: true, min: 0 })}
            />
          </div>

          <div className="flex flex-col mb-2">
            <span>{t("category")}</span>
            <select
              className="p-2 border rounded-md bg-muted select"
              {...register("categoryId", { required: true })}
            >
              <option value="">{t("select")}</option>
              {categories.map((c, idx) => (
                <option value={c.id} key={idx}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <button className="btn-primary w-full">{t("save")}</button>
        </div>

        {/* Selector de tallas y fotos */}
        <div className="w-full">
          {/* Select a size to offer it, then set its stock */}
          <div className="flex flex-col">
            <span>{t("sizesAndStock")}</span>
            <div className="grid grid-cols-2 gap-2 mt-1 mb-2">
              {SIZES.map((size) => {
                const offered = getValues("sizes").includes(size);
                return (
                  <div key={size} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSizeChanged(size)}
                      className={clsx(
                        "p-2 border rounded-md w-14 transition-all text-center",
                        { "bg-accent text-white": offered }
                      )}
                    >
                      {size}
                    </button>
                    {offered && (
                      <input
                        type="number"
                        min={0}
                        aria-label={t("stockFor", { size })}
                        className="p-2 border rounded-md bg-muted w-24"
                        {...register(`stock.${size}`, {
                          required: true,
                          min: 0,
                          valueAsNumber: true,
                        })}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col mb-2">
              <span>{t("images")}</span>
              <input
                type="file"
                {...register("images")}
                multiple
                className="p-2 border rounded-md bg-muted"
                accept="image/png, image/jpeg, image/webp, image/avif"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {product.images?.map((image) => (
                <div key={image.id}>
                  <ProductImage
                    alt={product.title ?? ""}
                    src={image.url}
                    width={300}
                    height={300}
                    className="rounded-t shadow-md"
                  />

                  <button
                    type="button"
                    onClick={() => deleteProductImage(image.id)}
                    className="btn-danger w-full rounded-b-xl"
                  >
                    {t("delete")}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </form>
    </>
  );
};
