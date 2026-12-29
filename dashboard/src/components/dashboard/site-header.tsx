import { Fragment } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { UserAvatar } from "@/components/dashboard/nav-user";
import { NotificationsMenu } from "@/components/dashboard/notifications-menu";
import { mobileScreen, ROLE_HOME } from "@/lib/mobileNav";
import { useChromeStore } from "@/store/chrome";
import { useAuthStore } from "@/store/auth";
import { ThemeToggle } from "@/components/dashboard/theme-toggle";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

type Crumb = { label: string; to?: string };

const SEGMENT_LABELS: Record<string, string> = {
  "": "Overview",
  profile: "Profile",
  users: "Users",
  orders: "Orders",
  notifications: "Notifications",
  stores: "Stores",
  shops: "Stores",
  products: "Products",
  categories: "Categories",
  brands: "Brands",
  seo: "Search & SEO",
  content: "Content",
  faq: "FAQ page",
  terms: "Terms page",
  privacy: "Privacy policy",
  support: "Support",
  reviews: "Product reviews",
  settings: "Site settings",
  identity: "Identity",
  header: "Header",
  footer: "Footer",
  home: "Home",
  shop: "Shop",
  social: "Social",
  "social-login": "Social login",
  sms: "SMS gateway",
  whatsapp: "WhatsApp",
  email: "Email provider",
  payment: "Payment",
  shipping: "Shipping",
  recaptcha: "reCAPTCHA",
  analytics: "Analytics",
  pixels: "Pixels",
  history: "History",
  backups: "Backups",
  new: "Create",
  design: "Page design",
  "super-admin": "Super Admin",
  admin: "Admin",
  moderator: "Moderator",
  vendor: "Vendor",
};

function titleCase(segment: string) {
  if (/^\d+$/.test(segment)) return "Detail";
  return segment
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function crumbsFromPath(pathname: string): Crumb[] {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) {
    return [{ label: "Overview" }];
  }

  const crumbs: Crumb[] = [{ label: "Dashboard", to: "/" }];
  let acc = "";
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]!;
    acc += `/${seg}`;
    const isLast = i === parts.length - 1;
    const label = SEGMENT_LABELS[seg] ?? titleCase(seg);
    crumbs.push(isLast ? { label } : { label, to: acc });
  }
  return crumbs;
}

/** Phone app bar: back arrow on inner screens, brand mark on the main ones. */
function MobileAppBarTitle() {
  const { pathname, search } = useLocation();
  const role = useAuthStore((state) => state.user?.role);
  const pageBack = useChromeStore((state) => state.backTo);
  const home = role ? ROLE_HOME[role] : "/";
  const screen = mobileScreen(pathname, search, home);
  const back = pageBack ?? screen.back;

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
      {back ? (
        <Link
          to={back}
          aria-label="Back"
          className="-ml-1.5 flex size-10 shrink-0 items-center justify-center rounded-full text-foreground active:bg-muted"
        >
          <ChevronLeft className="size-6" />
        </Link>
      ) : (
        <Link
          to={home}
          aria-label="Niyenin home"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-primary shadow-sm"
        >
          <img src="/logo/niyenin-white.png" alt="" className="size-5 object-contain" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        {pathname === home ? (
          <p className="text-[11px] leading-tight font-medium text-muted-foreground">Niyenin dashboard</p>
        ) : null}
        <p className="truncate text-[17px] leading-tight font-semibold tracking-tight">{screen.title}</p>
      </div>
    </div>
  );
}

export function SiteHeader() {
  const { pathname } = useLocation();
  const user = useAuthStore((state) => state.user);
  const crumbs = crumbsFromPath(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border/80 bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/80 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 max-md:h-[calc(3.75rem+env(safe-area-inset-top))] max-md:border-border/50 max-md:px-3 max-md:pt-[env(safe-area-inset-top)]">
      <MobileAppBarTitle />
      <div className="flex min-w-0 flex-1 items-center gap-2 max-md:hidden">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-1 hidden h-4 sm:block" />
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap overflow-hidden">
            {crumbs.map((crumb, index) => {
              const isLast = index === crumbs.length - 1;
              return (
                <Fragment key={`${crumb.label}-${index}`}>
                  {index > 0 ? (
                    <BreadcrumbSeparator className="hidden sm:block" />
                  ) : null}
                  <BreadcrumbItem
                    className={
                      index < crumbs.length - 1 ? "hidden sm:inline-flex" : undefined
                    }
                  >
                    {isLast || !crumb.to ? (
                      <BreadcrumbPage className="truncate font-medium">
                        {crumb.label}
                      </BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink asChild>
                        <Link to={crumb.to} className="truncate">
                          {crumb.label}
                        </Link>
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <div className="max-md:hidden">
          <ThemeToggle />
        </div>
        <NotificationsMenu />
        {user && pathname !== "/profile" ? (
          <Link to="/profile" aria-label="Profile" className="ml-1 rounded-full md:hidden">
            <UserAvatar user={user} className="size-9 rounded-full" />
          </Link>
        ) : null}
      </div>
    </header>
  );
}
