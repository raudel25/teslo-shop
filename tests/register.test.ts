import { describe, expect, it } from "vitest";
import bcryptjs from "bcryptjs";
import prisma from "@/lib/prisma";
import { register } from "@/actions/auth/register";

describe("register", () => {
  it("stores the email lowercased and the password hashed", async () => {
    const res = await register(" Ada ", " Ada@Example.COM ", "secret123");

    expect(res.ok).toBe(true);
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "ada@example.com" },
    });
    expect(user.name).toBe("Ada");
    expect(user.role).toBe("user");
    expect(await bcryptjs.compare("secret123", user.password)).toBe(true);
  });

  it("rejects an email that only differs in case", async () => {
    await register("Ada", "ada@example.com", "secret123");

    const res = await register("Ada", "ADA@example.com", "secret123");

    expect(res).toEqual({ ok: false, message: "The user already exists" });
    expect(await prisma.user.count()).toBe(1);
  });

  it.each([
    ["an invalid email", "Ada", "not-an-email", "secret123"],
    ["a short password", "Ada", "ada@example.com", "123"],
    ["a password over 72 characters", "Ada", "ada@example.com", "a".repeat(73)],
    ["an empty name", "  ", "ada@example.com", "secret123"],
  ])("rejects %s", async (_, name, email, password) => {
    expect((await register(name, email, password)).ok).toBe(false);
    expect(await prisma.user.count()).toBe(0);
  });
});
