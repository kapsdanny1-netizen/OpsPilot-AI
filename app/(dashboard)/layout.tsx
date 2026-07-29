import { auth, signOut } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function DashboardRootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  // @ts-ignore
  const memberships = session.user.memberships as Array<{ organizationId: string; slug: string; name: string; role: string }> | undefined;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b bg-background sticky top-0 z-50">
        <div className="container flex h-14 items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2 font-bold">
              <div className="h-6 w-6 rounded bg-primary text-primary-foreground flex items-center justify-center text-xs">O</div>
              OpsPilot AI
            </Link>
            {memberships && memberships.length > 0 && (
              <nav className="hidden md:flex gap-4 text-sm">
                {memberships.map((m) => (
                  <Link key={m.organizationId} href={`/${m.slug}`} className="hover:text-primary">{m.name}</Link>
                ))}
              </nav>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground hidden md:inline">{session.user.email}</span>
            <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
              <Button variant="ghost" size="sm" type="submit">Sign out</Button>
            </form>
          </div>
        </div>
      </header>
      <main className="flex-1 bg-muted/20">{children}</main>
    </div>
  );
}
