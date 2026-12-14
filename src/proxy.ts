import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

// Route protection by role (authConfig.callbacks.authorized). Next 16 calls
// middleware "proxy".
export default NextAuth(authConfig).auth;

export const config = {
  // https://nextjs.org/docs/app/api-reference/file-conventions/proxy#matcher
  matcher: ["/((?!api|_next/static|_next/image|.*\\.png$).*)"],
};
