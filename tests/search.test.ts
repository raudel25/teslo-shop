import { describe, expect, it } from "vitest";
import prisma from "@/lib/prisma";
import { searchProducts } from "@/actions/product/getProduct";
import { createProduct } from "./helpers";

const productNamed = async (name: string) => {
  const p = await createProduct();
  await prisma.product.update({
    where: { id: p.id },
    data: { title: name, slug: name },
  });
};

describe("searchProducts", () => {
  it("returns the closest matches first", async () => {
    // Inserted from worst to best match on purpose.
    await productNamed("shirtxx");
    await productNamed("shirtx");
    await productNamed("shirt");
    await productNamed("hoodie");

    const res = await searchProducts("shirt", {});

    expect(res.value?.data.map((p) => p.title)).toEqual([
      "shirt",
      "shirtx",
      "shirtxx",
    ]);
  });

  it("finds a word in the middle of the title", async () => {
    await productNamed("Men's Quilted Shirt Jacket");
    await productNamed("Kids Corp Jacket");
    await productNamed("Men's Haha Yes Tee");

    const res = await searchProducts("jacket", {});

    expect(res.value?.data.map((p) => p.title).sort()).toEqual([
      "Kids Corp Jacket",
      "Men's Quilted Shirt Jacket",
    ]);
  });

  it("matches LIKE wildcards literally", async () => {
    await productNamed("100% cotton tee");
    await productNamed("Plain tee");

    const res = await searchProducts("%", {});

    expect(res.value?.data.map((p) => p.title)).toEqual(["100% cotton tee"]);
  });
});
