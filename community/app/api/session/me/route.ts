import { NextResponse, type NextRequest } from "next/server";
import { fetchAsUser } from "@/lib/session";

/** `{ user }` when signed in, `{ user: null }` when not, 503 when the API could not tell us. */
export async function GET(request: NextRequest) {
  const result = await fetchAsUser(request, "/api/v1/community/me").catch(() => null);
  const status = result?.upstream.status ?? 503;
  if (!result || (status !== 200 && status !== 401 && status !== 403)) {
    return NextResponse.json({ message: "Could not check the session" }, { status: 503 });
  }
  const data = status === 200 ? await result.upstream.json().catch(() => null) : null;
  return result.saveCookies(
    NextResponse.json({ user: data?.user ?? null }, { headers: { "Cache-Control": "no-store" } }),
  );
}
