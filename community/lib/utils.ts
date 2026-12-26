import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function displayName(user: {
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
  shop?: { shop_name?: string | null } | null;
}) {
  if (user.shop?.shop_name) return user.shop.shop_name;
  const name = `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim();
  return name || user.username || "Member";
}

export function formatTaka(value: string | number | null | undefined) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return `৳${n.toLocaleString("en-BD", { maximumFractionDigits: 0 })}`;
}

export function timeAgo(iso: string) {
  const delta = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(delta / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
