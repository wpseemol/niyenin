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

export async function backendFetch(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  for (const [key, value] of Object.entries(appKeyHeaders())) headers.set(key, value);
  return fetch(`${SERVER_API_URL}${path}`, { ...init, headers, cache: "no-store" });
}

export const ACCESS_COOKIE = "nyn_community_access";
export const REFRESH_COOKIE = "nyn_community_refresh";

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
