import type { Mock } from "vitest";
import type { OrderStatus, Role, Size } from "@prisma/client";
import { auth } from "@/auth.config";
import prisma from "@/lib/prisma";

export async function resetDatabase() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;

  await prisma.$executeRawUnsafe(
    `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`
  );
}

type SessionUser = Awaited<ReturnType<typeof createUser>>;

// The role in the session can differ from the DB one to simulate a stale JWT.
export function loginAs(user: SessionUser | null, sessionRole?: Role) {
  (auth as unknown as Mock).mockResolvedValue(
    user
      ? {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            emailVerified: user.verifiedEmail,
            role: sessionRole ?? user.role,
          },
          expires: new Date(Date.now() + 60_000).toISOString(),
        }
      : null
  );
}

let sequence = 0;

export async function createUser(role: Role = "user") {
  sequence++;
  const { password, ...user } = await prisma.user.create({
    data: {
      name: `User ${sequence}`,
      email: `user${sequence}@test.com`,
      password: "not-a-real-hash",
      verifiedEmail: false,
      role,
    },
  });

  return user;
}

export const stockOf = async (productId: string, size: Size) =>
  (
    await prisma.productVariant.findUniqueOrThrow({
      where: { productId_size: { productId, size } },
    })
  ).stock;

// stock maps each size the product is offered in to its stock.
export async function createProduct({
  price = 10,
  stock = { M: 5, L: 5 } as Partial<Record<Size, number>>,
} = {}) {
  sequence++;
  const category = await prisma.category.create({
    data: {
      isMain: true,
      slug: `category-${sequence}`,
      label: "Category",
      title: "Category",
    },
  });

  return prisma.product.create({
    data: {
      title: `Product ${sequence}`,
      description: "Test product",
      slug: `product-${sequence}`,
      price,
      categoryId: category.id,
      variants: {
        create: Object.entries(stock).map(([size, stock]) => ({
          size: size as Size,
          stock,
        })),
      },
    },
  });
}

interface OrderLine {
  productId: string;
  price: number;
  quantity: number;
  size?: Size;
}

// Inserts an order directly, bypassing the createOrder action.
export async function insertOrder(
  userId: string,
  lines: OrderLine[],
  data: {
    transactionId?: string;
    paidAt?: Date;
    status?: OrderStatus;
    reservedUntil?: Date;
    createdAt?: Date;
  } = {}
) {
  // An order with paidAt is paid unless a status is given.
  const status = data.status ?? (data.paidAt ? "paid" : "pending");

  return prisma.order.create({
    data: {
      userId,
      tax: 15,
      deliveryAddress: deliveryAddress,
      status,
      // Pending orders get a reservation that hasn't ended.
      reservedUntil:
        status === "pending" ? new Date(Date.now() + 15 * 60_000) : null,
      ...data,
      orderProducts: {
        create: lines.map((l) => ({
          productId: l.productId,
          price: l.price,
          quantity: l.quantity,
          size: l.size ?? "M",
        })),
      },
    },
  });
}

export const deliveryAddress = {
  firstName: "Ada",
  lastName: "Lovelace",
  address: "Calle 1",
  postalCode: "10000",
  city: "Ciudad",
  countryId: "MX",
  phone: "5555555555",
};
