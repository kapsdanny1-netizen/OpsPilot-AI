import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpsPilot AI - Operations Hub for Teams",
  description: "Replace 30-60 minutes of manual daily triage with a single AI-generated brief and automated task routing.",
  keywords: ["operations", "AI", "task management", "productivity", "B2B SaaS"],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
