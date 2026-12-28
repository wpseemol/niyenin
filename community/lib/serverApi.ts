import { isIP } from "node:net";

const SERVER_API_URL = (process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001").replace(
  /\/$/,
  "",
);

export function appKeyHeaders() {
  const headers: Record<string, string> = {};
  const publicKey = process.env.API_PUBLIC_KEY?.trim();
  const secret = process.env.API_SECRET_KEY?.trim();
  if (publicKey) headers["X-Public-Key"] = publicKey;
  if (secret) headers["X-Api-Secret"] = secret;
  return headers;
}

/**
 * Who is really calling, for the API's login limits and its list of signed-in devices.
 * The API trusts the address only when `PROXY_IP_SECRET` matches (same as the storefront).
 */
export function clientHeaders(request: Request) {
  const headers: Record<string, string> = {};
  const userAgent = request.headers.get("user-agent");
  if (userAgent) headers["User-Agent"] = userAgent;

  const secret = process.env.PROXY_IP_SECRET?.trim();
  const hops = (request.headers.get("x-forwarded-for") ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  const ip = (hops.at(-1) ?? request.headers.get("x-real-ip") ?? "").replace(/^\[|\]$/g, "");
  if (secret && isIP(ip)) {
    headers["X-Client-Ip-Secret"] = secret;
    headers["X-Real-Client-Ip"] = ip;
  }
  return headers;
}

export async function backendFetch(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  for (const [key, value] of Object.entries(appKeyHeaders())) headers.set(key, value);
  return fetch(`${SERVER_API_URL}${path}`, { ...init, headers, cache: "no-store" });
}

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
