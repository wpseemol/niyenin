import type { Metadata } from "next";
import { Suspense } from "react";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { NotificationProvider } from "@/components/providers/NotificationProvider";
import { CommunityShell } from "@/components/shell/CommunityShell";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Niyenin Lookbook",
  description: "Looks, films, and live stages from the Niyenin market.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Blocking: applies the saved theme before first paint. */}
        <script id="niyenin-theme-init" dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-bg-base font-sans text-text-primary">
        <AuthProvider>
          <NotificationProvider>
            <Suspense fallback={<div className="min-h-screen bg-bg-base" />}>
              <CommunityShell>{children}</CommunityShell>
            </Suspense>
          </NotificationProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
