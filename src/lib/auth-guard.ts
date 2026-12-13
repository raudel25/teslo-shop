import { auth } from "@/auth.config";
import prisma from "@/lib/prisma";

// Server actions are public POST endpoints: never trust a userId sent by the
// client, always resolve the user from the session.
export async function getSessionUser() {
  const session = await auth();
  return session?.user ?? null;
}

// The role stored in the JWT can be stale (e.g. an admin that was demoted),
// so admin checks read the current role from the database.
export async function getAdminUser() {
  const user = await getSessionUser();
  if (!user) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { role: true },
  });

  return dbUser?.role === "admin" ? user : null;
}
