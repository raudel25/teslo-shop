import { describe, expect, it } from "vitest";
import prisma from "@/lib/prisma";
import { changeUserRole } from "@/actions/users/updateUser";
import { getPaginatedUsers } from "@/actions/users/getUser";
import {
  createOrUpdateProduct,
  deleteProductImage,
} from "@/actions/product/createOrUpdateProduct";
import { createOrUpdateCategory } from "@/actions/category/createOrUpdateCategory";
import {
  getOrder,
  getOrderStatus,
  getOrders,
  getOrdersByUser,
} from "@/actions/order/getOrder";
import { setAddress } from "@/actions/address/setAddress";
import { getAddress } from "@/actions/address/getAddress";
import { deleteAddress } from "@/actions/address/deleteAddress";
import {
  createProduct,
  createUser,
  deliveryAddress,
  insertOrder,
  loginAs,
} from "./helpers";

const roleOf = async (id: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id } })).role;

describe("changeUserRole", () => {
  it("rejects anonymous users", async () => {
    const user = await createUser();

    const res = await changeUserRole(user.id, "admin");

    expect(res.ok).toBe(false);
    expect(await roleOf(user.id)).toBe("user");
  });

  it("does not let a regular user promote themselves", async () => {
    const user = await createUser();
    loginAs(user);

    const res = await changeUserRole(user.id, "admin");

    expect(res).toEqual({ ok: false, message: "Unauthorized" });
    expect(await roleOf(user.id)).toBe("user");
  });

  it("checks the role in the database, not the one in the session", async () => {
    const demoted = await createUser("user");
    const other = await createUser();
    loginAs(demoted, "admin");

    const res = await changeUserRole(other.id, "admin");

    expect(res.ok).toBe(false);
    expect(await roleOf(other.id)).toBe("user");
  });

  it("lets an admin change another user's role without leaking the password", async () => {
    const admin = await createUser("admin");
    const user = await createUser();
    loginAs(admin);

    const res = await changeUserRole(user.id, "admin");

    expect(res.ok).toBe(true);
    expect(res.value).not.toHaveProperty("password");
    expect(await roleOf(user.id)).toBe("admin");
  });

  it("does not let an admin change their own role", async () => {
    const admin = await createUser("admin");
    loginAs(admin);

    const res = await changeUserRole(admin.id, "user");

    expect(res.ok).toBe(false);
    expect(await roleOf(admin.id)).toBe("admin");
  });
});

describe("getPaginatedUsers", () => {
  it("rejects regular users", async () => {
    loginAs(await createUser());

    expect((await getPaginatedUsers({})).ok).toBe(false);
  });

  it("never returns password hashes", async () => {
    loginAs(await createUser("admin"));
    await createUser();

    const res = await getPaginatedUsers({});

    expect(res.value?.data).toHaveLength(2);
    res.value?.data.forEach((u) => expect(u).not.toHaveProperty("password"));
  });
});

describe("catalog admin actions", () => {
  it("rejects regular users before touching any data", async () => {
    loginAs(await createUser());

    const unauthorized = { ok: false, message: "Unauthorized" };
    expect(await createOrUpdateProduct(new FormData())).toEqual(unauthorized);
    expect(await createOrUpdateCategory(new FormData())).toEqual(unauthorized);
    expect(await deleteProductImage("any-image-id")).toEqual(unauthorized);
  });
});

describe("orders", () => {
  const setup = async () => {
    const owner = await createUser();
    const other = await createUser();
    const product = await createProduct();
    const order = await insertOrder(owner.id, [
      { productId: product.id, price: 10, quantity: 1 },
    ]);
    return { owner, other, product, order };
  };

  it("returns an order to its owner", async () => {
    const { owner, order } = await setup();
    loginAs(owner);

    expect((await getOrder(order.id)).ok).toBe(true);
  });

  it("hides an order from other users as if it didn't exist", async () => {
    const { other, order } = await setup();
    loginAs(other);

    expect(await getOrder(order.id)).toEqual({
      ok: false,
      message: "Not found order",
    });
  });

  it("returns any order to an admin", async () => {
    const { order } = await setup();
    loginAs(await createUser("admin"));

    expect((await getOrder(order.id)).ok).toBe(true);
  });

  it("rejects anonymous users", async () => {
    const { order } = await setup();

    expect((await getOrder(order.id)).ok).toBe(false);
  });

  it("returns the status of an order only to its owner", async () => {
    const { owner, other, order } = await setup();

    loginAs(owner);
    expect(await getOrderStatus(order.id)).toEqual({
      ok: true,
      value: "pending",
    });

    loginAs(other);
    expect(await getOrderStatus(order.id)).toEqual({
      ok: false,
      message: "Not found order",
    });

    loginAs(null);
    expect((await getOrderStatus(order.id)).ok).toBe(false);
  });

  it("lists only the session user's orders", async () => {
    const { owner, other, product } = await setup();
    await insertOrder(other.id, [
      { productId: product.id, price: 10, quantity: 1 },
    ]);
    loginAs(owner);

    const res = await getOrdersByUser({});

    expect(res.value?.data).toHaveLength(1);
    expect(res.value?.data[0].userId).toBe(owner.id);
  });

  it("lists all orders only for admins", async () => {
    const { owner } = await setup();

    loginAs(owner);
    expect((await getOrders({})).ok).toBe(false);

    loginAs(await createUser("admin"));
    expect((await getOrders({})).value?.data).toHaveLength(1);
  });
});

describe("address", () => {
  it("reads, writes and deletes only the session user's address", async () => {
    const country = await prisma.country.create({
      data: { code: "MX", name: "Mexico" },
    });
    const address = { ...deliveryAddress, countryId: country.id };
    const user = await createUser();
    const other = await createUser();

    loginAs(other);
    await setAddress(address);

    loginAs(user);
    expect((await getAddress()).ok).toBe(false);

    await setAddress({ ...address, city: "Mine" });
    expect((await getAddress()).value?.city).toBe("Mine");

    await deleteAddress();
    expect((await getAddress()).ok).toBe(false);
    expect(
      await prisma.address.findUnique({ where: { userId: other.id } })
    ).not.toBeNull();
  });

  it("rejects anonymous users", async () => {
    expect((await getAddress()).ok).toBe(false);
    expect((await setAddress(deliveryAddress)).ok).toBe(false);
  });
});
