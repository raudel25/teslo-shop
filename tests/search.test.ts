import { describe, expect, it } from "vitest";
import prisma from "@/lib/prisma";
import { searchProducts } from "@/actions/product/getProduct";
import type { Size } from "@/interfaces";
import { createProduct } from "./helpers";

interface ProductOptions {
  price?: number;
  stock?: Partial<Record<Size, number>>;
  category?: string;
}

// A product with this title (also its slug) and, optionally, a category slug.
const productNamed = async (
  name: string,
  { price = 10, stock = { M: 5 }, category }: ProductOptions = {}
) => {
  const p = await createProduct({ price, stock });
  await prisma.product.update({
    where: { id: p.id },
    data: { title: name, slug: name },
  });
  if (category)
    await prisma.category.update({
      where: { id: p.categoryId },
      data: { slug: `${category}-${p.id}` },
    });
  return p;
};

const titles = async (params: Record<string, string>) =>
  (await searchProducts(params)).value!.data.map((p) => p.title);

describe("searchProducts", () => {
  it("returns the closest matches first", async () => {
    // Inserted from worst to best match on purpose.
    await productNamed("shirtxx");
    await productNamed("shirtx");
    await productNamed("shirt");
    await productNamed("hoodie");

    expect(await titles({ query: "shirt" })).toEqual([
      "shirt",
      "shirtx",
      "shirtxx",
    ]);
  });

  it("finds a word in the middle of the title", async () => {
    await productNamed("Men's Quilted Shirt Jacket");
    await productNamed("Kids Corp Jacket");
    await productNamed("Men's Haha Yes Tee");

    expect((await titles({ query: "jacket" })).sort()).toEqual([
      "Kids Corp Jacket",
      "Men's Quilted Shirt Jacket",
    ]);
  });

  it("tolerates typos in a word of a long title", async () => {
    await productNamed("Men's Quilted Shirt Jacket");
    await productNamed("Men's Haha Yes Tee");

    expect(await titles({ query: "jaket" })).toEqual([
      "Men's Quilted Shirt Jacket",
    ]);
  });

  it("matches LIKE wildcards literally", async () => {
    await productNamed("100% cotton tee");
    await productNamed("Plain tee");

    expect(await titles({ query: "%" })).toEqual(["100% cotton tee"]);
  });

  it("treats the query as data, not SQL", async () => {
    await productNamed("Plain tee");

    const res = await searchProducts({ query: `'; DROP TABLE "Product"; --` });

    expect(res.ok).toBe(true);
    expect(await prisma.product.count()).toBe(1);
  });
});

describe("search filters", () => {
  it("filters by category", async () => {
    const kids = await productNamed("Kids tee", { category: "kids" });
    await productNamed("Men tee", { category: "men" });
    const { slug } = await prisma.category.findUniqueOrThrow({
      where: { id: kids.categoryId },
    });

    expect(await titles({ category: slug })).toEqual(["Kids tee"]);
  });

  it("filters by a size that has stock", async () => {
    await productNamed("Has M", { stock: { M: 2, L: 0 } });
    await productNamed("M sold out", { stock: { M: 0, L: 4 } });
    await productNamed("No M", { stock: { L: 4 } });

    expect(await titles({ size: "M" })).toEqual(["Has M"]);
  });

  it("filters by price range, inclusive", async () => {
    await productNamed("Cheap", { price: 9.99 });
    await productNamed("Mid", { price: 20 });
    await productNamed("Pricey", { price: 50 });

    expect(await titles({ minPrice: "20", maxPrice: "50" })).toEqual([
      "Mid",
      "Pricey",
    ]);
  });

  it("filters out products with no stock in any size", async () => {
    await productNamed("Available", { stock: { M: 0, L: 1 } });
    await productNamed("Sold out", { stock: { M: 0, L: 0 } });

    expect(await titles({ inStock: "1" })).toEqual(["Available"]);
  });

  it("sorts by price", async () => {
    await productNamed("B", { price: 30 });
    await productNamed("A", { price: 10 });
    await productNamed("C", { price: 20 });

    expect(await titles({ sort: "price-asc" })).toEqual(["A", "C", "B"]);
    expect(await titles({ sort: "price-desc" })).toEqual(["B", "C", "A"]);
  });

  it("combines the query and the filters", async () => {
    await productNamed("Black tee", { price: 10 });
    await productNamed("White tee", { price: 40 });
    await productNamed("Black hoodie", { price: 10 });

    expect(await titles({ query: "tee", maxPrice: "20" })).toEqual([
      "Black tee",
    ]);
  });

  it("ignores values that don't parse instead of failing", async () => {
    await productNamed("Plain tee");

    const res = await searchProducts({
      maxPrice: "abc",
      minPrice: "-5",
      size: "HUGE",
      sort: "price; DROP TABLE x",
      inStock: "yes",
      page: "zero",
    });

    expect(res.value?.data.map((p) => p.title)).toEqual(["Plain tee"]);
    expect(res.value?.filters).toMatchObject({
      size: undefined,
      maxPrice: undefined,
      minPrice: undefined,
      sort: "relevance",
      inStock: false,
      page: 1,
    });
  });

  it("treats empty form fields as no filter", async () => {
    await productNamed("Plain tee");

    expect(
      await titles({ category: "", size: "", minPrice: "", maxPrice: "" })
    ).toEqual(["Plain tee"]);
  });

  it("paginates and counts the filtered results", async () => {
    for (let i = 0; i < 5; i++) await productNamed(`Tee ${i}`, { price: 10 });
    await productNamed("Expensive tee", { price: 100 });

    const res = await searchProducts({ maxPrice: "50", page: "2" }, 2);

    expect(res.value?.count).toBe(5);
    expect(res.value?.total).toBe(3);
    expect(res.value?.data.map((p) => p.title)).toEqual(["Tee 2", "Tee 3"]);
  });
});
