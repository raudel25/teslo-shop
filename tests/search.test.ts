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
});
