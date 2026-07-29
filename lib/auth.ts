import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import { prisma } from "./prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
    MicrosoftEntraID({
      clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
      clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
      issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
      allowDangerousEmailAccountLinking: true,
    }),
    Credentials({
      name: "Email and Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.passwordHash) return null;
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;
        return { id: user.id, email: user.email, name: user.name, image: user.image };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = (user as any).id || token.sub;
        // Fetch memberships to determine active org
        const memberships = await prisma.membership.findMany({
          where: { userId: token.id as string },
          include: { organization: true },
        });
        // @ts-ignore
        token.memberships = memberships.map((m) => ({
          organizationId: m.organizationId,
          role: m.role,
          slug: m.organization.slug,
          name: m.organization.name,
        }));
        if (memberships.length > 0 && !token.activeOrgId) {
          // @ts-ignore
          token.activeOrgId = memberships[0].organizationId;
        }
      }
      if (trigger === "update" && session?.activeOrgId) {
        // @ts-ignore
        token.activeOrgId = session.activeOrgId;
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        // @ts-ignore
        session.user.id = token.id as string;
        // @ts-ignore
        session.user.memberships = token.memberships;
        // @ts-ignore
        session.user.activeOrgId = token.activeOrgId;
      }
      return session;
    },
  },
});

export async function getCurrentUser() {
  const session = await auth();
  return session?.user ?? null;
}

export async function requireAuth() {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized");
  return session;
}

export async function requireOrgAccess(orgIdOrSlug: string) {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized");
  // @ts-ignore
  const memberships = (session.user as any).memberships as Array<{ organizationId: string; slug: string; role: string }>;
  // Try matching by id or slug
  let orgId = orgIdOrSlug;
  let membership = memberships?.find((m) => m.organizationId === orgIdOrSlug || m.slug === orgIdOrSlug);
  if (!membership) {
    // Fallback: query DB (user might have just joined)
    const mem = await prisma.membership.findFirst({
      where: {
        // @ts-ignore
        userId: session.user.id,
        OR: [{ organizationId: orgIdOrSlug }, { organization: { slug: orgIdOrSlug } }],
      },
      include: { organization: true },
    });
    if (!mem) throw new Error("Forbidden: not a member of org");
    orgId = mem.organizationId;
    membership = { organizationId: mem.organizationId, slug: mem.organization.slug, role: mem.role };
  }
  // Resolve orgId from slug if needed
  if (membership && membership.slug === orgIdOrSlug) orgId = membership.organizationId;
  return { session, orgId, role: membership?.role, membership };
}
