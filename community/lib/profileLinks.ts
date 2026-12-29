import type { CommunityProfileLinks } from "@/lib/types";

export const PROFILE_LINK_FIELDS = [
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/your-page" },
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/your-name" },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@your-channel" },
  { key: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@your-name" },
  { key: "x", label: "X", placeholder: "https://x.com/your-name" },
  { key: "website", label: "Website", placeholder: "https://your-site.com" },
] as const;

export function whatsappHref(phone: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}`;
}

export function filledProfileLinks(links: CommunityProfileLinks) {
  return PROFILE_LINK_FIELDS.filter((field) => Boolean(links[field.key]));
}
