"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Aperture, Clapperboard, Compass, Plus, Radio, Search } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { displayName } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Lookbook", icon: Compass },
  { href: "/live", label: "Stages", icon: Radio },
  { href: "/create", label: "Make", icon: Plus },
];

export function CommunityShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const liveRoom = /^\/live\/\d+/.test(pathname);

  if (liveRoom) return <>{children}</>;

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-40 border-b border-ink/8 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-ink text-paper">
              <Aperture className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-[11px] uppercase tracking-[0.22em] text-ink/45">Niyenin</span>
              <span className="font-serif text-lg leading-none">Lookbook</span>
            </span>
          </Link>
          <form
            className="ml-auto hidden min-w-[240px] flex-1 max-w-md items-center gap-2 rounded-full border border-ink/10 bg-white/70 px-4 py-2 md:flex"
            onSubmit={(event) => {
              event.preventDefault();
              const q = new FormData(event.currentTarget).get("q");
              router.push(q ? `/?q=${encodeURIComponent(String(q))}` : "/");
            }}
          >
            <Search className="h-4 w-4 text-ink/40" />
            <input
              name="q"
              placeholder="Search looks, makers, products"
              className="w-full bg-transparent text-sm outline-none placeholder:text-ink/35"
            />
          </form>
          <Link
            href="/live/start"
            className="hidden items-center gap-2 rounded-full bg-live px-4 py-2 text-sm font-medium text-white sm:inline-flex"
          >
            <Clapperboard className="h-4 w-4" />
            Go live
          </Link>
          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-full border border-ink/10 px-3 py-2 text-sm"
            >
              {displayName(user)}
            </button>
          ) : (
            <Link href="/login" className="rounded-full border border-ink/10 px-3 py-2 text-sm">
              Sign in
            </Link>
          )}
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[88px_minmax(0,1fr)]">
        <nav className="hidden lg:flex lg:flex-col lg:gap-2">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 rounded-3xl px-2 py-3 text-[11px] ${
                  active ? "bg-ink text-paper" : "text-ink/55 hover:bg-white/70"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <main>{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-ink/10 bg-paper/95 px-2 py-2 lg:hidden">
        {NAV.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className="flex flex-col items-center gap-1 text-[11px] text-ink/70">
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
        <Link href="/live" className="flex flex-col items-center gap-1 text-[11px] text-live">
          <Radio className="h-4 w-4" />
          Live
        </Link>
      </nav>
    </div>
  );
}
