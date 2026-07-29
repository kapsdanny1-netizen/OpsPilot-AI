import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function DashboardIndex() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  // @ts-ignore
  const memberships = session.user.memberships as Array<{ organizationId: string; slug: string; name: string }> | undefined;

  if (memberships && memberships.length === 1) {
    redirect(`/${memberships[0].slug}`);
  }

  // If no memberships, need to create org (user coming from OAuth without org)
  const userId = (session.user as any).id as string;
  const dbMemberships = await prisma.membership.findMany({ where: { userId }, include: { organization: true } });

  return (
    <div className="container py-12 space-y-8">
      <h1 className="text-3xl font-bold">Your workspaces</h1>
      {dbMemberships.length === 0 ? (
        <Card>
          <CardHeader><CardTitle>No workspace yet</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">You need to create or join an organization. If you signed up via OAuth, we’ll create a sample workspace.</p>
            <form action={async () => {
              "use server";
              const { auth } = await import("@/lib/auth");
              const { prisma } = await import("@/lib/prisma");
              const { slugify } = await import("@/lib/utils");
              const session = await auth();
              const userId = (session?.user as any).id;
              if (!userId) return;
              const email = session?.user?.email || "user";
              const name = session?.user?.name || email.split("@")[0];
              const orgName = `${name}'s Workspace`;
              let slug = slugify(orgName);
              let c=1;
              while (await prisma.organization.findUnique({ where: { slug } })) slug = `${slugify(orgName)}-${c++}`;
              const { redirect } = await import("next/navigation");
              const org = await prisma.organization.create({ data: { name: orgName, slug } });
              await prisma.membership.create({ data: { userId, organizationId: org.id, role: "OWNER" } });
              // redirect handled outside
            }}>
              <Button>Create sample workspace</Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-3 gap-6">
          {dbMemberships.map((m) => (
            <Card key={m.organizationId}>
              <CardHeader><CardTitle>{m.organization.name}</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">/{m.organization.slug} • {m.role}</p>
                <Button asChild className="w-full"><Link href={`/${m.organization.slug}`}>Open workspace</Link></Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
