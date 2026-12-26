import { z } from "zod";
import { findUnsafeInputReason } from "@/lib/safeInput";

const safe = (schema: z.ZodString) =>
  schema.superRefine((value, ctx) => {
    const reason = findUnsafeInputReason(value);
    if (reason) ctx.addIssue({ code: "custom", message: reason });
  });

export const loginSchema = z.object({
  email: safe(z.string().trim().email("Enter a valid email").max(255)),
  password: safe(z.string().min(1, "Enter your password").max(128)),
  totp_code: safe(z.string().trim().max(16)).optional(),
});

export const createPostSchema = z.object({
  body: safe(z.string().trim().max(2000, "Keep it under 2000 characters")),
  product_id: z.string().trim().optional(),
});

export const commentSchema = z.object({
  body: safe(z.string().trim().min(1, "Write a comment").max(500)),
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

export type LoginValues = z.infer<typeof loginSchema>;
export type CreatePostValues = z.infer<typeof createPostSchema>;
export type CommentValues = z.infer<typeof commentSchema>;
export type LiveStartValues = z.infer<typeof liveStartSchema>;
