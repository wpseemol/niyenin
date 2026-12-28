import { NextResponse, type NextRequest } from "next/server";
import { backendFetch, clientHeaders } from "@/lib/serverApi";
import { startSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const csrfToken = request.headers.get("x-csrf-token") ?? body?.csrfToken;
  const cookie = request.headers.get("cookie") ?? "";
  const upstream = await backendFetch("/api/v1/community/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...clientHeaders(request),
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body ?? {}),
  }).catch(() => null);
  if (!upstream) {
    return NextResponse.json({ message: "Sign-in is not available right now. Try again." }, { status: 503 });
  }

  const data = await upstream.json().catch(() => ({ message: "Login failed" }));
  if (!upstream.ok) return NextResponse.json(data, { status: upstream.status });
  if (!data.user || !data.accessToken || !data.refreshToken) {
    return NextResponse.json({ message: "Login failed" }, { status: 502 });
  }

  const response = NextResponse.json({ user: data.user, message: data.message });
  await startSession(request, response, data.user, {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  });
  return response;
}
