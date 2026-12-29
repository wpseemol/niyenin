import { NextResponse, type NextRequest } from "next/server";
import { backendFetch, clientHeaders } from "@/lib/serverApi";
import { startSession } from "@/lib/session";
import type { SessionUser } from "@/lib/types";
import { socialLoginSchema } from "@/lib/validators/community";

const UPSTREAM: Record<"google" | "facebook" | "apple", string> = {
  google: "/api/auth/google",
  facebook: "/api/auth/facebook",
  apple: "/api/auth/apple",
};

/** Shopper social sign-in. Tokens stay in the httpOnly session, same as password login. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = socialLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Validation failed", errors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { provider, ...credentials } = parsed.data;
  const upstream = await backendFetch(UPSTREAM[provider], {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...clientHeaders(request),
    },
    body: JSON.stringify(credentials),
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
  await startSession(request, response, data.user as SessionUser, {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  });
  return response;
}
