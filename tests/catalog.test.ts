import { beforeEach, describe, expect, it, vi } from "vitest";
import prisma from "@/lib/prisma";
import {
  createOrUpdateProduct,
  deleteProductImage,
} from "@/actions/product/createOrUpdateProduct";
import { createOrUpdateCategory } from "@/actions/category/createOrUpdateCategory";
import { createProduct, createUser, loginAs } from "./helpers";

const cloudinary = vi.hoisted(() => ({
  config: vi.fn(),
  uploader: { upload: vi.fn(), destroy: vi.fn() },
}));
vi.mock("cloudinary", () => ({ v2: cloudinary }));

const cloudinaryUrl = (publicId: string) =>
  `https://res.cloudinary.com/demo/image/upload/v1712345678/${publicId}.jpg`;

let uploads = 0;

beforeEach(async () => {
  vi.clearAllMocks();
  uploads = 0;
  cloudinary.uploader.upload.mockImplementation(async () => ({
    secure_url: cloudinaryUrl(`img-${++uploads}`),
  }));
  cloudinary.uploader.destroy.mockResolvedValue({ result: "ok" });
  loginAs(await createUser("admin"));
});

const image = (type = "image/png", bytes = 10) =>
  new File([new Uint8Array(bytes)], "photo", { type });

const productForm = async (
  fields: Record<string, string> = {},
  images: File[] = []
) => {
  const category = await prisma.category.create({
    data: { isMain: true, slug: "shirts", label: "Shirts", title: "Shirts" },
  });

  const form = new FormData();
  const values = {
    title: "Black shirt",
    slug: "Black Shirt  Unisex",
    description: "A shirt",
    price: "19.99",
    inStock: "4",
    sizes: "M,L",
    categoryId: category.id,
    ...fields,
  };
  Object.entries(values).forEach(([k, v]) => form.append(k, v));
  images.forEach((img) => form.append("images", img));
  return form;
};

describe("createOrUpdateProduct", () => {
  it("normalizes the slug and uploads images with their real type", async () => {
    const res = await createOrUpdateProduct(
      await productForm({}, [image("image/webp")])
    );

    expect(res.ok).toBe(true);
    expect(res.value?.slug).toBe("black-shirt-unisex");
    expect(res.value?.images.map((i) => i.url)).toEqual([cloudinaryUrl("img-1")]);
    expect(cloudinary.uploader.upload.mock.calls[0][0]).toMatch(
      /^data:image\/webp;base64,/
    );
  });

  it("ignores the empty file browsers send when no image is selected", async () => {
    const res = await createOrUpdateProduct(
      await productForm({}, [new File([], "", { type: "application/octet-stream" })])
    );

    expect(res.ok).toBe(true);
    expect(cloudinary.uploader.upload).not.toHaveBeenCalled();
  });

  it.each([
    ["a file that isn't an image", image("application/pdf")],
    ["an image over 5 MB", image("image/png", 5 * 1024 * 1024 + 1)],
  ])("rejects %s without uploading anything", async (_, file) => {
    const res = await createOrUpdateProduct(await productForm({}, [file]));

    expect(res.ok).toBe(false);
    expect(cloudinary.uploader.upload).not.toHaveBeenCalled();
    expect(await prisma.product.count()).toBe(0);
  });

  it("removes the uploaded images when the product can't be saved", async () => {
    await createProduct().then((p) =>
      prisma.product.update({ where: { id: p.id }, data: { slug: "taken" } })
    );

    const res = await createOrUpdateProduct(
      await productForm({ slug: "taken" }, [image(), image()])
    );

    expect(res).toEqual({
      ok: false,
      message: "There is a product with the same slug",
    });
    expect(cloudinary.uploader.destroy.mock.calls.map((c) => c[0]).sort()).toEqual(
      ["img-1", "img-2"]
    );
    expect(await prisma.image.count()).toBe(0);
  });

  it("removes the other uploads when one of them fails", async () => {
    cloudinary.uploader.upload
      .mockResolvedValueOnce({ secure_url: cloudinaryUrl("ok") })
      .mockRejectedValueOnce(new Error("Cloudinary is down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await createOrUpdateProduct(
      await productForm({}, [image(), image()])
    );

    expect(res).toEqual({
      ok: false,
      message: "An error occurred while uploading the images",
    });
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("ok");
    expect(await prisma.product.count()).toBe(0);
  });

  it("hides unexpected errors behind a generic message", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    // A category that doesn't exist makes Prisma throw a foreign key error.
    const res = await createOrUpdateProduct(
      await productForm({ categoryId: "00000000-0000-4000-8000-000000000000" })
    );

    expect(res).toEqual({
      ok: false,
      message: "Something went wrong, please try again",
    });
    expect(error).toHaveBeenCalled();
  });

  it("allows a product without stock", async () => {
    const res = await createOrUpdateProduct(await productForm({ inStock: "0" }));

    expect(res.ok).toBe(true);
    expect(res.value?.inStock).toBe(0);
  });

  it.each([
    ["an unknown size", { sizes: "M,HUGE" }],
    ["a fractional stock", { inStock: "1.5" }],
  ])("rejects %s", async (_, fields) => {
    const res = await createOrUpdateProduct(await productForm(fields));

    expect(res).toEqual({ ok: false, message: "Invalid form" });
  });
});

describe("deleteProductImage", () => {
  it("deletes the image from the database and from Cloudinary", async () => {
    const product = await createProduct();
    const img = await prisma.image.create({
      data: {
        url: cloudinaryUrl("folder/photo"),
        products: { connect: { id: product.id } },
      },
    });

    expect(await deleteProductImage(img.id)).toEqual({ ok: true });
    expect(await prisma.image.count()).toBe(0);
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith("folder/photo");
  });

  it("does not call Cloudinary for local seed images", async () => {
    const img = await prisma.image.create({ data: { url: "1740176-00-A_0_2000.jpg" } });

    expect(await deleteProductImage(img.id)).toEqual({ ok: true });
    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
  });

  it("fails cleanly for an image that doesn't exist", async () => {
    expect(await deleteProductImage("missing")).toEqual({
      ok: false,
      message: "Not found image",
    });
  });
});

describe("createOrUpdateCategory", () => {
  it("normalizes the slug", async () => {
    const form = new FormData();
    form.append("title", "Kids");
    form.append("label", "Kids");
    form.append("slug", " Kids Wear ");
    form.append("isMain", "true");

    const res = await createOrUpdateCategory(form);

    expect(res.value?.slug).toBe("kids-wear");
  });
});
