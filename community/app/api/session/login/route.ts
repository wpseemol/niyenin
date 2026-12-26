import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, backendFetch, cookieOptions } from "@/lib/serverApi";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const csrfToken = request.headers.get("x-csrf-token") ?? body?.csrfToken;
  const cookie = request.headers.get("cookie") ?? "";
  const upstream = await backendFetch("/api/v1/community/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
  const data = await upstream.json().catch(() => ({ message: "Login failed" }));
  const response = NextResponse.json(
    upstream.ok ? { user: data.user, message: data.message } : data,
    { status: upstream.status },
  );
  if (upstream.ok && data.accessToken) {
    response.cookies.set(ACCESS_COOKIE, data.accessToken, cookieOptions(60 * 60));
    if (data.refreshToken) {
      response.cookies.set(REFRESH_COOKIE, data.refreshToken, cookieOptions(60 * 60 * 24 * 365));
    }
  }
  return response;
}
