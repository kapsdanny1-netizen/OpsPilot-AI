import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  pages: {
    signIn: "/login",
    verifyRequest: "/verify-request",
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isOnDashboard = nextUrl.pathname.startsWith("/dashboard") || nextUrl.pathname.match(/^\/[^/]+$/)?.[0] !== undefined && nextUrl.pathname.split("/").length === 2 && !nextUrl.pathname.startsWith("/login") && !nextUrl.pathname.startsWith("/signup") && !nextUrl.pathname.startsWith("/pricing") && !nextUrl.pathname.startsWith("/security") && nextUrl.pathname !== "/";
      // Simplify: protect /:orgId/* and /dashboard
      const protectedPrefixes = ["/dashboard"];
      const isProtected = protectedPrefixes.some(p => nextUrl.pathname.startsWith(p)) || /^\/[a-z0-9-]+\/(tasks|meetings|risks|settings|kpis)/.test(nextUrl.pathname) || /^\/[a-z0-9-]+$/.test(nextUrl.pathname) && !["/login","/signup","/pricing","/security","/"].includes(nextUrl.pathname);
      if (isProtected) {
        return isLoggedIn;
      }
      return true;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
