import type { Metadata } from "next";
import { Suspense } from "react";
import { Fraunces, Outfit } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { CommunityShell } from "@/components/shell/CommunityShell";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Niyenin Lookbook",
  description: "Looks, films, and live stages from the Niyenin market.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="min-h-full">
        <AuthProvider>
          <Suspense fallback={<div className="min-h-screen bg-paper" />}>
            <CommunityShell>{children}</CommunityShell>
          </Suspense>
        </AuthProvider>
      </body>
    </html>
  );
}
