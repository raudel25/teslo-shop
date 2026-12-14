import { getTranslations } from "next-intl/server";

// An error whose message is safe to show to the user.
export class UserFacingError extends Error {}

// Unexpected errors (Prisma, network...) can leak internals, so they are
// logged and replaced by a generic message.
export const toErrorMessage = async (error: unknown) => {
  if (error instanceof UserFacingError) return error.message;

  console.error(error);
  return (await getTranslations("errors"))("generic");
};
