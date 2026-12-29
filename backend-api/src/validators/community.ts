import { z } from "zod";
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
});

export const communityPersonQuerySchema = communityFeedQuerySchema.pick({ cursor: true, limit: true });

export const communityProfileSchema = z.object({
  first_name: safe(1, 100),
  last_name: withSafeInput(z.string().trim().max(100)),
  bio: withSafeInput(z.string().trim().max(300)).default(""),
  city: withSafeInput(z.string().trim().max(80)).default(""),
});

export const communityCreatePostSchema = z.object({
  body: withSafeInput(z.string().trim().max(2000)).default(""),
  product_id: z
    .union([z.string().trim().regex(/^\d{1,19}$/), z.literal(""), z.null()])
    .optional(),
  /** Photos or a video follow, so followers are told after the upload. */
  media_pending: z.boolean().optional(),
});

/** Author edit. `product_id` null or "" takes the product off the post. The slug stays. */
export const communityUpdatePostSchema = z.object({
  body: withSafeInput(z.string().trim().max(2000)).default(""),
  product_id: z
    .union([z.string().trim().regex(/^\d{1,19}$/), z.literal(""), z.null()])
    .optional(),
});

export const communityFollowNotifySchema = z.object({ notify: z.boolean() });

export const communityCommentSchema = z.object({
  body: safe(1, 500),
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
