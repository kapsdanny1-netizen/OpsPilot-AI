export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="hidden md:flex flex-col justify-between p-10 bg-muted">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground font-bold">O</div>
          <span className="font-bold text-xl">OpsPilot AI</span>
        </div>
        <div className="space-y-4">
          <blockquote className="text-lg leading-relaxed">“OpsPilot cut our morning triage from 45 minutes to 5. The daily brief is now the first thing our leads open.”</blockquote>
          <p className="text-sm text-muted-foreground">— Ops Manager, 120-person services team</p>
        </div>
        <div className="text-xs text-muted-foreground">Secure • Multi-tenant • RLS • Audit logs • SOC2-ready</div>
      </div>
      <div className="flex items-center justify-center p-8">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
