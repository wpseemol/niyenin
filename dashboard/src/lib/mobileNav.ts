import type { StaffRole } from "@/lib/api";

export const ROLE_HOME: Record<StaffRole, string> = {
  super_admin: "/",
  admin: "/",
  moderator: "/moderator",
  vendor: "/vendor",
};

const SCREEN_TITLES: Record<string, string> = {
  "/": "Overview",
  "/orders": "Orders",
  "/users": "Users",
  "/stores": "Stores",
  "/shops": "Stores",
  "/products": "Products",
  "/categories": "Categories",
  "/brands": "Brands",
  "/seo": "Search & SEO",
  "/content/home": "Home content",
  "/content/faq": "FAQ page",
  "/content/terms": "Terms page",
  "/content/privacy": "Privacy policy",
  "/chats": "Customer chats",
  "/support/inbox": "Support inbox",
  "/support/tickets": "Help & support",
  "/support/settings": "Support channels",
  "/support/reviews": "Product reviews",
  "/support/seller-applications": "Seller applications",
  "/super-admin": "Super Admin",
  "/admin": "Admin",
  "/moderator": "Moderator",
  "/vendor": "Vendor",
};

const DETAIL_NAMES: Record<string, { create?: string; detail: string }> = {
  "/orders": { detail: "Order details" },
  "/users": { detail: "Edit user" },
  "/stores": { create: "New store", detail: "Store settings" },
  "/shops": { create: "New store", detail: "Store settings" },
  "/products": { create: "New product", detail: "Edit product" },
  "/categories": { create: "New category", detail: "Edit category" },
  "/brands": { create: "New brand", detail: "Edit brand" },
  "/support/inbox": { detail: "Conversation" },
  "/support/tickets": { detail: "Conversation" },
};

/** Title + optional back target for the phone app bar. */
export function mobileScreen(
  pathname: string,
  search: string,
  home: string,
): { title: string; back?: string } {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;

  if (path === "/profile") return { title: "Profile", back: home };
  if (path === "/notifications") return { title: "Notifications", back: home };
  if (path === "/settings" || path.startsWith("/settings/")) return { title: "Site settings" };
  if (path === "/brands" && new URLSearchParams(search).get("mine") === "1") {
    return { title: "My brands" };
  }
  if (path === home) return { title: "Overview" };
  if (SCREEN_TITLES[path]) return { title: SCREEN_TITLES[path] };

  const parts = path.split("/").filter(Boolean);
  const last = parts.at(-1);
  if (last === "design" && parts[0] === "stores") {
    return { title: "Store page", back: `/stores/${parts[1]}` };
  }
  if (last === "showcase" && parts[0] === "brands") {
    return { title: "Brand page", back: `/brands/${parts[1]}` };
  }

  const parent = `/${parts.slice(0, -1).join("/")}`;
  const names = DETAIL_NAMES[parent];
  if (names) {
    return {
      title: last === "new" && names.create ? names.create : names.detail,
      back: parent,
    };
  }
  return { title: "Niyenin" };
}
