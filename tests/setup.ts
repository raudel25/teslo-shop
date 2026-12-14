import { afterAll, beforeEach, vi } from "vitest";
import prisma from "@/lib/prisma";
import { loginAs, resetDatabase } from "./helpers";

// The session is controlled by each test through loginAs().
vi.mock("@/auth.config", () => ({ auth: vi.fn() }));

// revalidatePath needs a Next.js request context that doesn't exist here.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// Translations need the locale of a request; tests use the English messages
// with the real translator, so they assert the texts users see.
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../messages/en.json")).default;
  return {
    getTranslations: async (namespace?: string) =>
      createTranslator({ locale: "en", messages, namespace: namespace as never }),
    getLocale: async () => "en",
  };
});

beforeEach(async () => {
  await resetDatabase();
  loginAs(null);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});
