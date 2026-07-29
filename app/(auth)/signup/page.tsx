"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, orgName }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Signup failed");
      // Auto sign in
      const signRes = await signIn("credentials", { email, password, redirect: false });
      if (signRes?.error) throw new Error(signRes.error);
      window.location.href = "/dashboard";
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create workspace</CardTitle>
        <CardDescription>Start your 14-day trial, no credit card required</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={handleSignup} className="space-y-4">
          <div className="space-y-2">
            <Label>Organization name</Label>
            <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} required placeholder="Acme Operations" />
          </div>
          <div className="space-y-2">
            <Label>Your name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Alex Doe" />
          </div>
          <div className="space-y-2">
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@company.com" />
          </div>
          <div className="space-y-2">
            <Label>Password</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>{loading ? "Creating..." : "Create workspace"}</Button>
        </form>
        <div className="relative">
          <div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
          <div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-2 text-muted-foreground">Or</span></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => signIn("google", { callbackUrl: "/dashboard" })}>Google</Button>
          <Button variant="outline" onClick={() => signIn("microsoft-entra-id", { callbackUrl: "/dashboard" })}>Microsoft</Button>
        </div>
        <p className="text-center text-sm text-muted-foreground">Already have an account? <Link href="/login" className="underline">Sign in</Link></p>
      </CardContent>
    </Card>
  );
}
