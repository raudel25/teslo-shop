// An error whose message is safe to show to the user.
export class UserFacingError extends Error {}

// Unexpected errors (Prisma, network...) can leak internals, so they are
// logged and replaced by a generic message.
export const toErrorMessage = (error: unknown) => {
  if (error instanceof UserFacingError) return error.message;

  console.error(error);
  return "Something went wrong, please try again";
};
