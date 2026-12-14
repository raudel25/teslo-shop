"use server";

import { getTranslations } from "next-intl/server";
import { ApiResponse } from "@/interfaces";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import bcryptjs from "bcryptjs";
import { z } from "zod";

const registerSchema = z.object({
  name: z.string().trim().min(1).max(255),
  // Login lowercases the email, so it must be stored lowercased too.
  email: z.string().trim().toLowerCase().email(),
  // bcrypt ignores everything after 72 bytes.
  password: z.string().min(6).max(72),
});

export async function register(
  name: string,
  email: string,
  password: string
): Promise<ApiResponse<{}>> {
  const t = await getTranslations("errors");
  const parsed = registerSchema.safeParse({ name, email, password });
  if (!parsed.success) return { ok: false, message: t("invalidData") };

  const data = parsed.data;

  try {
    await prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        password: await bcryptjs.hash(data.password, 10),
        verifiedEmail: false,
      },
    });
  } catch (error) {
    // Unique constraint on email: also covers two concurrent registrations.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return { ok: false, message: t("userExists") };

    throw error;
  }

  return { ok: true };
}
