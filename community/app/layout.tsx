import type { Metadata } from "next";
import { Suspense } from "react";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { CommunityShell } from "@/components/shell/CommunityShell";

export const metadata: Metadata = {
  title: "Niyenin Lookbook",
  description: "Looks, films, and live stages from the Niyenin market.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-bg-base font-sans text-text-primary">
        <AuthProvider>
          <Suspense fallback={<div className="min-h-screen bg-bg-base" />}>
            <CommunityShell>{children}</CommunityShell>
          </Suspense>
        </AuthProvider>
      </body>
    </html>
  );
}
