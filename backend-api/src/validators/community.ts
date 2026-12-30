import { z } from "zod";
import { normalizePhone, PHONE_FORMAT_MESSAGE } from "../lib/phone.js";
import { withSafeInput } from "./customerAuth.js";

const safe = (min: number, max: number) =>
  withSafeInput(z.string().trim().min(min).max(max));

const loginId = withSafeInput(z.string().trim().min(1).max(255));

/** Email or username. `email` stays accepted so an older lookbook build still signs in. */
export const communityLoginSchema = z
  .object({
    identifier: loginId.optional(),
    email: loginId.optional(),
    password: withSafeInput(z.string().min(1).max(128)),
    totp_code: withSafeInput(z.string().trim().max(16)).optional(),
    captchaToken: z.string().trim().max(4096).optional(),
    csrfToken: z.string().trim().max(512).optional(),
  })
  .refine((data) => Boolean(data.identifier || data.email), {
    message: "Enter your email or username",
    path: ["identifier"],
  });

export const communityRefreshSchema = z.object({
  refreshToken: withSafeInput(
    z
      .string()
      .trim()
      .min(20)
      .max(4096)
      .regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/, "Invalid refresh token format"),
  ),
});

export const communityFeedQuerySchema = z.object({
  q: withSafeInput(z.string().trim().max(80)).optional(),
  kind: z.enum(["text", "image", "video", "mixed", "live"]).optional(),
  cursor: z.string().trim().regex(/^\d{1,19}$/).optional(),
  limit: z.coerce.number().int().min(1).max(40).default(20),
  /** `1`: only posts from pages the signed-in user follows. */
  following: z.literal("1").optional(),
  /** Guest home feed shuffle. Same seed keeps the random order across pages. */
  seed: z.coerce.number().int().min(1).max(1_000_000_000).optional(),
});

export const communityPersonQuerySchema = communityFeedQuerySchema.pick({ cursor: true, limit: true });

const SOCIAL_HOSTS = {
  facebook: ["facebook.com", "fb.com", "fb.me"],
  instagram: ["instagram.com"],
  youtube: ["youtube.com", "youtu.be"],
  tiktok: ["tiktok.com"],
  x: ["x.com", "twitter.com"],
} as const;

function hostAllowed(host: string, allowed: readonly string[]) {
  const value = host.toLowerCase();
  return allowed.some((item) => value === item || value.endsWith(`.${item}`));
}

/** Empty clears the link. A bare host gets https://. Only https links are stored. */
function profileLink(hosts: readonly string[] | null, label: string) {
  return z.preprocess(
    (value) => {
      if (value == null) return "";
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      if (!trimmed) return "";
      if (/^https?:\/\//i.test(trimmed)) return trimmed;
      if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed;
      return `https://${trimmed}`;
    },
    withSafeInput(z.string().trim().max(255)).superRefine((value, ctx) => {
      if (!value) return;
      let url: URL;
      try {
        url = new URL(value);
      } catch {
        ctx.addIssue({ code: "custom", message: `Enter a full ${label} link` });
        return;
      }
      if (url.protocol !== "https:") {
        ctx.addIssue({ code: "custom", message: "Links must start with https://" });
        return;
      }
      if (hosts && !hostAllowed(url.hostname, hosts)) {
        ctx.addIssue({
          code: "custom",
          message: `Use ${hosts[0] === "instagram.com" || hosts[0] === "x.com" ? "an" : "a"} ${hosts[0]} link`,
        });
      }
    }).transform((value) => (value ? new URL(value).toString() : "")),
  );
}

const optionalWhatsapp = z.preprocess(
  (value) => (value == null ? "" : value),
  withSafeInput(z.string().trim().max(30)).transform((value, ctx) => {
    if (!value) return "";
    const normalized = normalizePhone(value);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: PHONE_FORMAT_MESSAGE });
      return z.NEVER;
    }
    return normalized;
  }),
);

export const communityProfileSchema = z.object({
  first_name: safe(1, 100),
  last_name: withSafeInput(z.string().trim().max(100)),
  bio: withSafeInput(z.string().trim().max(300)).default(""),
  city: withSafeInput(z.string().trim().max(80)).default(""),
  whatsapp: optionalWhatsapp.default(""),
  facebook: profileLink(SOCIAL_HOSTS.facebook, "Facebook"),
  instagram: profileLink(SOCIAL_HOSTS.instagram, "Instagram"),
  youtube: profileLink(SOCIAL_HOSTS.youtube, "YouTube"),
  tiktok: profileLink(SOCIAL_HOSTS.tiktok, "TikTok"),
  x: profileLink(SOCIAL_HOSTS.x, "X"),
  website: profileLink(null, "website"),
});

export const communityCreatePostSchema = z.object({
  body: withSafeInput(z.string().trim().max(2000)).default(""),
  product_id: z
    .union([z.string().trim().regex(/^\d{1,19}$/), z.literal(""), z.null()])
    .optional(),
  audience: z.enum(["public", "followers"]).optional(),
  /** Photos or a video follow, so followers are told after the upload. */
  media_pending: z.boolean().optional(),
});

/** Author edit. `product_id` null or "" takes the product off the post. The slug stays. */
export const communityUpdatePostSchema = z.object({
  body: withSafeInput(z.string().trim().max(2000)).optional(),
  product_id: z
    .union([z.string().trim().regex(/^\d{1,19}$/), z.literal(""), z.null()])
    .optional(),
  audience: z.enum(["public", "followers"]).optional(),
  published: z.boolean().optional(),
});

export const communityFollowNotifySchema = z.object({ notify: z.boolean() });

export const communityCommentSchema = z.object({
  body: safe(1, 500),
});

/** New post comment. `parent_id` is the comment being answered. */
export const communityPostCommentSchema = communityCommentSchema.extend({
  parent_id: z
    .union([z.string().trim().regex(/^\d{1,19}$/), z.null()])
    .optional(),
});

export const communityCommentListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(400).optional(),
});

export const communityLiveStartSchema = z.object({
  title: safe(2, 160),
  playback_url: z
    .union([
      withSafeInput(
        z
          .string()
          .trim()
          .max(500)
          .url("Playback URL must be a valid http(s) link")
          .refine((value) => /^https?:\/\//i.test(value), "Playback URL must be http(s)"),
      ),
      z.literal(""),
      z.null(),
    ])
    .optional(),
  product_ids: z.array(z.string().trim().regex(/^\d{1,19}$/)).max(8).optional(),
});

export const communityLiveChatQuerySchema = z.object({
  after: z.coerce.number().int().min(0).optional(),
});

export const communityLiveFeatureSchema = z.object({
  product_id: z.union([z.string().trim().regex(/^\d{1,19}$/), z.null()]),
});

export const communityProductSearchSchema = z.object({
  q: withSafeInput(z.string().trim().max(80)).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});
