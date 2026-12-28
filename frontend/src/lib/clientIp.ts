import { headers } from "next/headers";
import { isIP } from "node:net";

/**
 * The shopper's browser and address, for the API's session list and rate limiter.
 *
 * The API keeps one session per user + User-Agent. Without the real one, every device reports
 * `node`, shares a session, and signing in or out on one breaks the others.
 *
 * Vercel appends the real client as the last `x-forwarded-for` hop.
 * The API trusts the address only when `PROXY_IP_SECRET` matches. Never put that
 * secret in a `NEXT_PUBLIC_` variable.
 */
export async function trustedClientHeaders(): Promise<Record<string, string>> {
  const incoming = await headers();
  const userAgent = incoming.get("user-agent");
  const browser: Record<string, string> = userAgent ? { "User-Agent": userAgent } : {};

  const secret = process.env.PROXY_IP_SECRET?.trim();
  if (!secret) return browser;

  const forwarded = incoming.get("x-forwarded-for") ?? "";
  const parts = forwarded
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const ip = (parts.at(-1) ?? incoming.get("x-real-ip") ?? "").replace(/^\[|\]$/g, "");
  if (!ip || ip.length > 45 || isIP(ip) === 0) return browser;

  return {
    ...browser,
    "X-Client-Ip-Secret": secret,
    "X-Real-Client-Ip": ip,
  };
}
