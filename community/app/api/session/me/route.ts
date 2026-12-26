import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, backendFetch } from "@/lib/serverApi";

export async function GET() {
  const jar = await cookies();
  const access = jar.get(ACCESS_COOKIE)?.value;
  if (!access) return NextResponse.json({ user: null });
  const upstream = await backendFetch("/api/v1/community/me", {
    headers: { Authorization: `Bearer ${access}` },
  });
  if (!upstream.ok) return NextResponse.json({ user: null });
  const data = await upstream.json();
  return NextResponse.json({ user: data.user ?? null });
}
