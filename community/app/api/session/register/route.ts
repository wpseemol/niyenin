import { NextResponse, type NextRequest } from "next/server";
import { backendFetch, clientHeaders } from "@/lib/serverApi";
import { startSession } from "@/lib/session";
import type { SessionUser } from "@/lib/types";
import { registerSchema } from "@/lib/validators/community";

/** Create a shopper account. Tokens stay in the httpOnly session. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Validation failed", errors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const csrfToken = request.headers.get("x-csrf-token") ?? (typeof body?.csrfToken === "string" ? body.csrfToken : "");
  const cookie = request.headers.get("cookie") ?? "";
  const captchaToken =
    typeof body?.captchaToken === "string" && body.captchaToken.length > 0 && body.captchaToken.length <= 4096
      ? body.captchaToken
      : undefined;
  const upstream = await backendFetch("/api/auth/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...clientHeaders(request),
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify({
      ...parsed.data,
      ...(csrfToken ? { csrfToken } : {}),
      ...(captchaToken ? { captchaToken } : {}),
    }),
  }).catch(() => null);
  if (!upstream) {
    return NextResponse.json({ message: "Could not create the account right now. Try again." }, { status: 503 });
  }

  const data = await upstream.json().catch(() => ({ message: "Registration failed" }));
  if (!upstream.ok) return NextResponse.json(data, { status: upstream.status });
  if (!data.user || !data.accessToken || !data.refreshToken) {
    return NextResponse.json({ message: "Registration failed" }, { status: 502 });
  }

  const response = NextResponse.json({ user: data.user, message: data.message }, { status: 201 });
  await startSession(request, response, data.user as SessionUser, {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  });
  return response;
}
