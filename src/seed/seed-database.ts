import prisma from "../lib/prisma";
import { initialData } from "./seed";
import bcryptjs from "bcryptjs";
import { countries } from "./seed-country";

// The sample data has one stock number per product; it's split evenly
// across its sizes, like the migration that introduced variants.
const splitStock = <T>(stock: number, sizes: T[]) =>
  sizes.map((size, i) => ({
    size,
    stock: Math.floor(stock / sizes.length) + (i < stock % sizes.length ? 1 : 0),
  }));

async function main() {
  console.log("Seeding database");

  // Children before parents, sequentially: running the deletes in parallel
  // caused foreign key errors and deadlocks.
  await prisma.$transaction([
    prisma.orderProduct.deleteMany(),
    prisma.order.deleteMany(),
    prisma.address.deleteMany(),
    prisma.user.deleteMany(),
    prisma.product.deleteMany(),
    prisma.image.deleteMany(),
    prisma.category.deleteMany(),
    prisma.country.deleteMany(),
  ]);

  await prisma.category.createMany({ data: initialData.categories });

  const categories = await prisma.category.findMany();

  for (const p of initialData.products) {
    const category = categories.find((c) => c.slug === p.category);
    if (!category) throw new Error(`Unknown category ${p.category}`);

    await prisma.product.create({
      data: {
        title: p.title,
        description: p.description,
        price: p.price,
        categoryId: category.id,
        slug: p.slug,
        variants: { create: splitStock(p.inStock, p.sizes) },
        images: { create: p.images.map((img) => ({ url: img })) },
      },
    });
  }

  await prisma.user.createMany({
    data: await Promise.all(
      initialData.users.map(async (u) => ({
        ...u,
        verifiedEmail: true,
        password: await bcryptjs.hash(u.password, 10),
      }))
    ),
  });

  await prisma.country.createMany({ data: countries });

  console.log(`Seeded ${initialData.products.length} products`);
}

if (process.env.NODE_ENV !== "production") {
  main()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
