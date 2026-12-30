import { z } from "zod";
import { findUnsafeInputReason } from "@/lib/safeInput";

const safe = (schema: z.ZodString) =>
  schema.superRefine((value, ctx) => {
    const reason = findUnsafeInputReason(value);
    if (reason) ctx.addIssue({ code: "custom", message: reason });
  });

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const usernamePattern = /^@?[a-zA-Z0-9._-]{3,50}$/;

export const loginSchema = z.object({
  identifier: safe(
    z
      .string()
      .trim()
      .min(1, "Enter your email or username")
      .max(255)
      .refine(
        (value) => (value.includes("@") && !value.startsWith("@") ? emailPattern.test(value) : usernamePattern.test(value)),
        "Enter a valid email or username",
      ),
  ),
  password: safe(z.string().min(1, "Enter your password").max(128)),
  totp_code: safe(z.string().trim().max(16)).optional(),
});

export const registerSchema = z.object({
  first_name: safe(z.string().trim().min(1, "Enter your first name").max(100)),
  last_name: safe(z.string().trim().min(1, "Enter your last name").max(100)),
  email: safe(z.string().trim().email("Enter a valid email").max(255)),
  password: safe(z.string().min(8, "Password must be at least 8 characters").max(128)),
});

export const registerFormSchema = registerSchema
  .extend({
    confirmPassword: safe(z.string().min(1, "Confirm your password").max(128)),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

const optionalName = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  safe(z.string().trim().min(1).max(100)).optional(),
);

/** Tokens come from the provider SDKs. Length checks only — they are not typed text. */
export const socialLoginSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("google"),
    accessToken: z.string().trim().min(20).max(8192),
  }),
  z.object({
    provider: z.literal("facebook"),
    accessToken: z
      .string()
      .trim()
      .min(20)
      .max(4096)
      .regex(/^[A-Za-z0-9_.|-]+$/, "Invalid Facebook token format"),
  }),
  z.object({
    provider: z.literal("apple"),
    idToken: z
      .string()
      .trim()
      .min(20)
      .max(8192)
      .regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/, "Invalid Apple token format"),
    firstName: optionalName,
    lastName: optionalName,
  }),
]);

export const createPostSchema = z.object({
  body: safe(z.string().trim().max(2000, "Keep it under 2000 characters")),
  product_id: z.string().trim().optional(),
  audience: z.enum(["public", "followers"]),
});

export const commentSchema = z.object({
  body: safe(z.string().trim().min(1, "Write a comment").max(500)),
});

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

function profileLink(hosts: readonly string[] | null, label: string) {
  return safe(z.string().trim().max(255)).superRefine((value, ctx) => {
    if (!value) return;
    const candidate = /^https?:\/\//i.test(value)
      ? value
      : /^[a-z][a-z0-9+.-]*:/i.test(value)
        ? value
        : `https://${value}`;
    let url: URL;
    try {
      url = new URL(candidate);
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
  });
}

function normalizeWhatsapp(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const hasPlus = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^01[3-9]\d{8}$/.test(digits)) return `+880${digits.slice(1)}`;
  if (/^1[3-9]\d{8}$/.test(digits)) return `+880${digits}`;
  if (/^8801[3-9]\d{8}$/.test(digits)) return `+${digits}`;
  if ((hasPlus || trimmed.startsWith("00")) && /^[1-9]\d{7,14}$/.test(digits) && !digits.startsWith("880")) {
    return `+${digits}`;
  }
  return null;
}

export const profileSchema = z.object({
  first_name: safe(z.string().trim().min(1, "Enter your first name").max(100)),
  last_name: safe(z.string().trim().max(100)),
  bio: safe(z.string().trim().max(300, "Keep it under 300 characters")),
  city: safe(z.string().trim().max(80)),
  whatsapp: safe(z.string().trim().max(30)).refine(
    (value) => !value || normalizeWhatsapp(value) !== null,
    "Enter a valid mobile number (e.g. 01712345678 or +8801712345678)",
  ),
  facebook: profileLink(SOCIAL_HOSTS.facebook, "Facebook"),
  instagram: profileLink(SOCIAL_HOSTS.instagram, "Instagram"),
  youtube: profileLink(SOCIAL_HOSTS.youtube, "YouTube"),
  tiktok: profileLink(SOCIAL_HOSTS.tiktok, "TikTok"),
  x: profileLink(SOCIAL_HOSTS.x, "X"),
  website: profileLink(null, "website"),
});

export const liveStartSchema = z.object({
  title: safe(z.string().trim().min(2, "Give the stage a title").max(160)),
  playback_url: z
    .string()
    .trim()
    .max(500)
    .optional()
    .refine((value) => !value || /^https?:\/\//i.test(value), "Use an http(s) playback link"),
});

export type ProfileValues = z.infer<typeof profileSchema>;
export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerFormSchema>;
export type CreatePostValues = z.infer<typeof createPostSchema>;
export type CommentValues = z.infer<typeof commentSchema>;
export type LiveStartValues = z.infer<typeof liveStartSchema>;
