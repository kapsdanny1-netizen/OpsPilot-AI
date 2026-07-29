import { requireOrgAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default async function OrgLayout({ children, params }: { children: React.ReactNode; params: { orgId: string } }) {
  let orgData: any = null;
  try {
    const { orgId } = await requireOrgAccess(params.orgId);
    orgData = await prisma.organization.findUnique({ where: { id: orgId } });
  } catch (e) {
    // Let child handle
  }

  const slug = params.orgId; // could be slug or id; links use same param
  const nav = [
    { href: `/${slug}`, label: "Home" },
    { href: `/${slug}/tasks`, label: "Tasks" },
    { href: `/${slug}/meetings`, label: "Meetings" },
    { href: `/${slug}/risks`, label: "Risks" },
    { href: `/${slug}/kpis`, label: "KPIs" },
    { href: `/${slug}/settings`, label: "Settings" },
  ];

  return (
    <div className="container py-6 grid grid-cols-12 gap-6">
      <aside className="col-span-12 md:col-span-3 lg:col-span-2 space-y-6">
        <div className="space-y-2">
          <h2 className="font-semibold text-lg">{orgData?.name || slug}</h2>
          {orgData && (
            <div className="flex gap-2 text-xs">
              <Badge variant="secondary">{orgData.plan}</Badge>
              <Badge variant="outline">{orgData.creditBalance} credits</Badge>
            </div>
          )}
        </div>
        <nav className="space-y-1">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="flex px-3 py-2 rounded-md text-sm hover:bg-accent hover:text-accent-foreground">
              {item.label}
            </Link>
          ))}
        </nav>
        {orgData && orgData.creditBalance < 200 && (
          <div className="p-3 rounded-lg bg-yellow-50 border border-yellow-200 text-xs">
            <p className="font-semibold text-yellow-800">Low AI credits</p>
            <p className="text-yellow-700">Only {orgData.creditBalance} credits left. <Link href={`/${slug}/settings`} className="underline">Buy more</Link></p>
          </div>
        )}
      </aside>
      <section className="col-span-12 md:col-span-9 lg:col-span-10">{children}</section>
    </div>
  );
}
