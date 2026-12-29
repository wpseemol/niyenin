import { useEffect, useState } from "react";
import {
  ChevronRight,
  ClipboardList,
  House,
  LayoutGrid,
  LogOut,
  MessagesSquare,
  Moon,
  Package,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isMobileNavActive, mobileNavGroups } from "@/components/dashboard/app-sidebar";
import { UserAvatar } from "@/components/dashboard/nav-user";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useIsMobile } from "@/hooks/use-mobile";
import { signOutStaff } from "@/lib/api";
import { ROLE_HOME } from "@/lib/mobileNav";
import { STORE_CHAT_ROLES } from "@/lib/rbac";
import { useAuthStore } from "@/store/auth";
import { useChromeStore } from "@/store/chrome";
import { cn } from "@/lib/utils";

type Tab = { to: string; label: string; icon: LucideIcon; badge?: number };

function within(pathname: string, to: string) {
  return to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
}

function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-primary px-1 text-[10px] leading-none font-bold text-white ring-2 ring-background",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function TabBody({ icon: Icon, label, active, badge = 0 }: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  badge?: number;
}) {
  return (
    <>
      <span
        className={cn(
          "relative flex h-7 w-12 items-center justify-center rounded-full transition-colors",
          active && "bg-brand-tint",
        )}
      >
        <Icon className={cn("size-5", active && "stroke-[2.25]")} />
        <CountBadge count={badge} className="-top-0.5 right-1.5" />
      </span>
      <span className={cn("text-[10.5px] leading-none", active ? "font-semibold" : "font-medium")}>
        {label}
      </span>
    </>
  );
}

function tabClass(active: boolean) {
  return cn(
    "flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-xl transition-transform outline-none select-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring/50",
    active ? "text-brand-deep" : "text-muted-foreground",
  );
}

/** Hides the tab bar while the on-screen keyboard is up. */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const el = document.activeElement;
      const typing =
        el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLInputElement && !["checkbox", "radio", "range", "file", "button"].includes(el.type)) ||
        (el instanceof HTMLElement && el.isContentEditable);
      setOpen(typing && window.innerHeight - viewport.height > 150);
    };
    viewport.addEventListener("resize", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      viewport.removeEventListener("resize", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
    };
  }, []);
  return open;
}

export function MobileNav() {
  const user = useAuthStore((state) => state.user);
  const supportUnread = useChromeStore((state) => state.supportUnread);
  const chatUnread = useChromeStore((state) => state.chatUnread);
  const isMobile = useIsMobile();
  const { pathname, search, key } = useLocation();
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
  const keyboardOpen = useKeyboardOpen();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const menuOpen = isMobile && openAt === key;
  const close = () => setOpenAt(null);

  if (!isMobile || !user) return null;

  const home = ROLE_HOME[user.role];
  const groups = mobileNavGroups(user.role);
  const isActive = (to: string) => isMobileNavActive(pathname, search, to);

  const tabs: Tab[] = [
    { to: home, label: "Home", icon: House },
    { to: "/orders", label: "Orders", icon: ClipboardList },
    { to: "/products", label: "Products", icon: Package },
    ...(STORE_CHAT_ROLES.includes(user.role)
      ? [{ to: "/chats", label: "Chats", icon: MessagesSquare, badge: chatUnread }]
      : []),
  ];
  const onTab = tabs.some((t) => within(pathname, t.to));
  const isDark = resolvedTheme === "dark";
  const name = `${user.first_name} ${user.last_name}`.trim() || user.username || user.email;
  const badgeFor = (badge?: "support" | "chats") =>
    badge === "support" ? supportUnread : badge === "chats" ? chatUnread : 0;

  return (
    <>
      <nav
        aria-label="Main"
        data-slot="mobile-nav"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_24px_rgb(0_0_0/0.06)] backdrop-blur-xl transition-transform duration-200 md:hidden",
          keyboardOpen && "translate-y-full",
        )}
      >
        <div className="mx-auto grid h-16 max-w-lg auto-cols-fr grid-flow-col px-1.5 py-1">
          {tabs.map((tab) => {
            const active = !menuOpen && within(pathname, tab.to);
            return (
              <Link
                key={tab.to}
                to={tab.to}
                aria-current={within(pathname, tab.to) ? "page" : undefined}
                onClick={() => {
                  if (pathname === tab.to && !search) window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={tabClass(active)}
              >
                <TabBody icon={tab.icon} label={tab.label} active={active} badge={tab.badge} />
              </Link>
            );
          })}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={() => setOpenAt(key)}
            className={tabClass(menuOpen || !onTab)}
          >
            <TabBody icon={LayoutGrid} label="More" active={menuOpen || !onTab} badge={supportUnread} />
          </button>
        </div>
      </nav>

      <Sheet open={menuOpen} onOpenChange={(open) => setOpenAt(open ? key : null)}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="max-h-[90dvh] gap-0 overflow-hidden rounded-t-3xl border-border/70 bg-background data-[state=closed]:duration-200 data-[state=open]:duration-300"
        >
          <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
          <div className="flex shrink-0 items-center justify-between px-4 pt-2 pb-3">
            <SheetTitle className="text-lg tracking-tight">Menu</SheetTitle>
            <SheetDescription className="sr-only">All dashboard sections and account options</SheetDescription>
            <SheetClose
              aria-label="Close menu"
              className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground"
            >
              <X className="size-4" />
            </SheetClose>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <Link
              to="/profile"
              onClick={close}
              className="flex items-center gap-3 rounded-2xl bg-[#14361c] p-3.5 text-white active:opacity-90"
            >
              <UserAvatar user={user} className="size-11 rounded-full ring-white/30" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{name}</span>
                <span className="block truncate text-xs text-white/70 capitalize">
                  {user.role.replaceAll("_", " ")}
                </span>
                {user.email ? <span className="block truncate text-xs text-white/60">{user.email}</span> : null}
              </span>
              <ChevronRight className="size-4 shrink-0 text-white/70" />
            </Link>

            {groups.map((group) => (
                <section key={group.label}>
                  <h3 className="mb-2 px-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {group.label}
                  </h3>
                  <div className="grid grid-cols-4 gap-x-2 gap-y-3">
                    {group.links.map((link) => {
                      const active = isActive(link.to);
                      return (
                        <Link
                          key={link.to}
                          to={link.to}
                          onClick={close}
                          aria-current={active ? "page" : undefined}
                          className="flex min-w-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
                        >
                          <span
                            className={cn(
                              "relative flex size-13 items-center justify-center rounded-2xl border",
                              active
                                ? "border-brand-primary/40 bg-brand-primary text-white"
                                : "border-border/70 bg-muted/50 text-foreground",
                            )}
                          >
                            <link.icon className="size-5" />
                            <CountBadge count={badgeFor(link.badge)} className="-top-1 -right-1" />
                          </span>
                          <span
                            className={cn(
                              "line-clamp-2 text-[11px] leading-tight",
                              active ? "font-semibold text-brand-deep" : "text-foreground/80",
                            )}
                          >
                            {link.label}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}

            <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-muted/40">
              <label className="flex min-h-13 items-center gap-3 px-4 text-sm font-medium">
                {isDark ? <Moon className="size-5 text-muted-foreground" /> : <Sun className="size-5 text-muted-foreground" />}
                <span className="flex-1">Dark mode</span>
                <Switch aria-label="Dark mode" checked={isDark} onCheckedChange={(on) => setTheme(on ? "dark" : "light")} />
              </label>
              <button
                type="button"
                onClick={() => {
                  close();
                  void signOutStaff().finally(() => navigate("/login"));
                }}
                className="flex min-h-13 w-full items-center gap-3 px-4 text-left text-sm font-medium text-destructive active:bg-destructive/10"
              >
                <LogOut className="size-5" />
                Log out
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
