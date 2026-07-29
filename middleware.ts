import NextAuth from "next-auth";
import { authConfig } from "./lib/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  // auth() already handles authorized callback from auth.config
  return;
});

export const config = {
  matcher: [
    // Protect dashboard and org routes
    "/dashboard/:path*",
    "/:orgId/tasks/:path*",
    "/:orgId/meetings/:path*",
    "/:orgId/risks/:path*",
    "/:orgId/settings/:path*",
    "/:orgId/kpis/:path*",
  ],
};
