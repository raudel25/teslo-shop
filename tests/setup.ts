import { afterAll, beforeEach, vi } from "vitest";
import prisma from "@/lib/prisma";
import { loginAs, resetDatabase } from "./helpers";

// The session is controlled by each test through loginAs().
vi.mock("@/auth.config", () => ({ auth: vi.fn() }));

// revalidatePath needs a Next.js request context that doesn't exist here.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(async () => {
  await resetDatabase();
  loginAs(null);
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await prisma.$disconnect();
});
