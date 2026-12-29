import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { MobileNav } from "@/components/dashboard/mobile-nav";
import { useIsMobile } from "@/hooks/use-mobile";
import { SiteHeader } from "@/components/dashboard/site-header";
import { MotionProvider, m, useMotionSafe } from "@/components/motion";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

/**
 * Nested settings tabs (Identity → Header → …) share one chrome.
 * Keying the full pathname remounts the whole page and causes a jump —
 * keep `/settings/*` under a stable transition key.
 */
function routeTransitionKey(pathname: string) {
  if (pathname === "/settings" || pathname.startsWith("/settings/")) {
    return "/settings";
  }
  return pathname;
}

/** Route enter: `pageEnter` (fade + slight x). Login keeps `FadeUp` rise separately. */
function PageTransition() {
  const { pathname } = useLocation();
  const { pageEnter } = useMotionSafe();
  const isMobile = useIsMobile();

  // Phones open each screen at the top, like a native app.
  useEffect(() => {
    if (isMobile) window.scrollTo({ top: 0 });
  }, [isMobile, pathname]);

  return (
    <m.div
      key={routeTransitionKey(pathname)}
      data-slot="page-content"
      initial="hidden"
      animate="show"
      variants={pageEnter}
      className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-5 p-4 max-md:min-w-0 max-md:gap-4 max-md:px-3 max-md:pt-3 max-md:pb-[calc(var(--mobile-nav-h)+1.25rem)] md:gap-6 md:p-6 lg:p-8"
    >
      <Outlet />
    </m.div>
  );
}

export function DashboardLayout() {
  return (
    <MotionProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="bg-muted/25 max-md:min-w-0 max-md:bg-muted/50">
          <SiteHeader />
          <div className="relative flex flex-1 flex-col">
            <PageTransition />
          </div>
        </SidebarInset>
        <MobileNav />
      </SidebarProvider>
    </MotionProvider>
  );
}
