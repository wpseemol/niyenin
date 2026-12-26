import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  backendFetch,
  cookieOptions,
} from "@/lib/serverApi";

type RouteContext = { params: Promise<{ path: string[] }> };

function isAllowedPath(path: string[]) {
  if (path.length === 0) return false;
  return path.every(
    (segment) =>
      segment.length > 0 &&
      segment !== "." &&
      segment !== ".." &&
      !/[\\/\u0000-\u001f\u007f]/.test(segment),
  );
}

function rewriteSetCookie(value: string) {
  return value.replace(/;\s*Domain=[^;]*/gi, "").replace(/;\s*Secure/gi, process.env.NODE_ENV === "production" ? "; Secure" : "");
}

async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  if (!isAllowedPath(path)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const targetPath = `/api/${path.map(encodeURIComponent).join("/")}`;
  const search = new URL(request.url).search;
  const jar = await cookies();
  const method = request.method;
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
  const contentType = request.headers.get("content-type") ?? undefined;
  const csrfToken = request.headers.get("x-csrf-token") ?? undefined;
  const cookieHeader = request.headers.get("cookie") ?? undefined;

  const headers: Record<string, string> = {
    ...(contentType ? { "Content-Type": contentType } : {}),
    ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
    ...(cookieHeader ? { Cookie: cookieHeader } : {}),
  };

  let access = jar.get(ACCESS_COOKIE)?.value;
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  if (access) headers.Authorization = `Bearer ${access}`;

  let upstream = await backendFetch(`${targetPath}${search}`, { method, body, headers });

  if (upstream.status === 401 && refresh && !targetPath.includes("/auth/login")) {
    const refreshed = await backendFetch("/api/v1/community/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: refresh }),
    });
    if (refreshed.ok) {
      const data = (await refreshed.json()) as { accessToken?: string; refreshToken?: string };
      access = data.accessToken;
      if (access) headers.Authorization = `Bearer ${access}`;
      upstream = await backendFetch(`${targetPath}${search}`, { method, body, headers });
      const payload = await upstream.arrayBuffer();
      const response = new NextResponse(payload, {
        status: upstream.status,
        headers: { "Content-Type": upstream.headers.get("content-type") || "application/json" },
      });
      if (access) response.cookies.set(ACCESS_COOKIE, access, cookieOptions(60 * 60));
      if (data.refreshToken) response.cookies.set(REFRESH_COOKIE, data.refreshToken, cookieOptions(60 * 60 * 24 * 365));
      return response;
    }
  }

  const payload = await upstream.arrayBuffer();
  const response = new NextResponse(payload, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("content-type") || "application/json" },
  });
  const setCookie = upstream.headers.getSetCookie?.() ?? [];
  for (const cookie of setCookie) {
    response.headers.append("Set-Cookie", rewriteSetCookie(cookie));
  }
  return response;
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
