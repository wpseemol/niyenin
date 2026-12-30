"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { NotificationBell } from "@/components/shell/NotificationBell";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { AuthorAvatar } from "@/components/ui/author";
import { LookIcon, type LookIconName } from "@/components/ui/look-icon";
import { displayName } from "@/lib/utils";
import { btnPrimary } from "@/lib/ui";

const NAV: { href: string; label: string; icon: LookIconName }[] = [
  { href: "/", label: "Lookbook", icon: "lookbook" },
  { href: "/live", label: "Stages", icon: "stages" },
  { href: "/create", label: "Make", icon: "make" },
];

export function CommunityShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();
  const liveRoom = /^\/live\/\d+/.test(pathname);
  const scroller = useRef<HTMLDivElement>(null);
  // Auth is unknown on the server, so keep the header the same until the browser has mounted.
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // The content area scrolls instead of the window, so start each new page at the top.
  useLayoutEffect(() => {
    if (!window.location.hash) scroller.current?.scrollTo({ top: 0 });
  }, [pathname]);

  // Scroll keys do nothing while focus is on <body> or in the header, so pass them to the content area.
  useEffect(() => {
    if (liveRoom) return;
    const onKey = (event: KeyboardEvent) => {
      const box = scroller.current;
      const target = event.target as HTMLElement;
      if (!box || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const inHeader = box.parentElement?.querySelector("header")?.contains(target);
      if (target !== document.body && !inHeader) return;
      if (target.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === " " && target.closest("button, a, [role='switch'], [role='button']")) return;

      const page = box.clientHeight * 0.85;
      const next: Record<string, number> = {
        ArrowDown: box.scrollTop + 48,
        ArrowUp: box.scrollTop - 48,
        PageDown: box.scrollTop + page,
        PageUp: box.scrollTop - page,
        " ": box.scrollTop + (event.shiftKey ? -page : page),
        Home: 0,
        End: box.scrollHeight,
      };
      if (!(event.key in next)) return;
      event.preventDefault();
      box.scrollTo({ top: next[event.key] });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [liveRoom]);

  if (liveRoom) return <>{children}</>;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg-base text-text-primary">
      <header className="relative z-40 shrink-0 border-b border-border-default bg-bg-surface">
        <div className="container mx-auto flex items-center gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-3">
            {/* File names are the logo colour's target: `white` = for light backgrounds, `dark` = for dark ones. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo/niyenin-white.png" alt="Niyenin" className="h-8 w-auto dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo/niyenin-dark.png" alt="Niyenin" className="hidden h-8 w-auto dark:block" />
            <span className="hidden border-l border-border-default pl-3 text-sm font-semibold text-text-primary sm:block">
              Lookbook
            </span>
          </Link>
          <form
            className="ml-auto hidden min-w-60 max-w-md flex-1 items-center gap-2 rounded border border-border-default bg-bg-surface px-3 py-2 md:flex"
            onSubmit={(event) => {
              event.preventDefault();
              const q = new FormData(event.currentTarget).get("q");
              router.push(q ? `/?q=${encodeURIComponent(String(q))}` : "/");
            }}
          >
            <LookIcon name="search" />
            <input
              name="q"
              placeholder="Search looks, makers, products"
              className="w-full bg-transparent text-sm outline-none placeholder:text-text-secondary"
            />
          </form>
          <Link
            href="/live/start"
            className="ml-auto hidden items-center justify-center gap-2 whitespace-nowrap rounded bg-brand-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-hover sm:inline-flex md:ml-0"
          >
            <LookIcon name="go-live" tone="white" />
            Go live
          </Link>
          <ThemeToggle className="ml-auto sm:ml-0" />
          {ready && user && <NotificationBell />}
          {ready && user ? (
            <Link
              href="/account"
              aria-label={`Your account, ${displayName(user.author)}`}
              title="Your account"
              className="shrink-0 rounded-full ring-brand-primary ring-offset-2 ring-offset-bg-surface transition-shadow hover:ring-2 focus-visible:ring-2 focus-visible:outline-none"
            >
              <AuthorAvatar author={user.author} />
            </Link>
          ) : !ready || loading ? (
            <span aria-hidden className="size-10 shrink-0 rounded-full bg-bg-subtle" />
          ) : (
            <Link href="/login" className={`${btnPrimary} whitespace-nowrap`}>
              Sign in
            </Link>
          )}
        </div>
        <form
          className="container mx-auto flex items-center gap-2 border-t border-border-default px-4 py-2 sm:px-6 md:hidden"
          onSubmit={(event) => {
            event.preventDefault();
            const q = new FormData(event.currentTarget).get("q");
            router.push(q ? `/?q=${encodeURIComponent(String(q))}` : "/");
          }}
        >
          <div className="flex w-full items-center gap-2 rounded border border-border-default bg-bg-surface px-3 py-2">
            <LookIcon name="search" />
            <input
              name="q"
              placeholder="Search looks, makers, products"
              className="w-full bg-transparent text-sm outline-none placeholder:text-text-secondary"
            />
          </div>
        </form>
      </header>

      <div ref={scroller} className="community-scroller relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        <div className="container mx-auto grid grid-cols-1 gap-6 px-4 py-6 pb-24 sm:px-6 lg:grid-cols-[88px_minmax(0,1fr)] lg:pb-6">
          <nav className="hidden lg:flex lg:flex-col lg:gap-2">
            {NAV.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-[11px] font-medium ${
                    active
                      ? "border-brand-primary bg-brand-primary text-white"
                      : "border-border-default bg-bg-surface text-text-secondary hover:border-brand-primary hover:text-brand-primary"
                  }`}
                >
                  <LookIcon name={item.icon} tone={active ? "white" : "theme"} className="size-6" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <main>{children}</main>
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border-default bg-bg-surface px-2 py-2 lg:hidden">
        {NAV.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 text-[11px] ${active ? "font-semibold text-brand-primary" : "text-text-secondary"}`}
            >
              <LookIcon name={item.icon} />
              {item.label}
            </Link>
          );
        })}
        <Link
          href={ready && user ? "/account" : "/login"}
          className={`flex flex-col items-center gap-1 text-[11px] ${pathname.startsWith("/account") ? "font-semibold text-brand-primary" : "text-text-secondary"}`}
        >
          {ready && user ? <AuthorAvatar author={user.author} className="size-5 text-[10px]" /> : <LookIcon name="makers" />}
          Account
        </Link>
      </nav>
    </div>
  );
}
