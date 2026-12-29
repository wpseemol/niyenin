import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { fetchAsUser, updateSharedUser } from "@/lib/session";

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
  // Login, refresh and logout go through /api/session/*, which keeps the tokens out of the response.
  const joined = path.join("/").toLowerCase();
  const issuesTokens =
    path.slice(0, 3).join("/").toLowerCase() === "v1/community/auth" ||
    joined === "auth/login" ||
    joined === "auth/register" ||
    joined === "auth/refresh" ||
    joined === "auth/google" ||
    joined === "auth/facebook" ||
    joined === "auth/apple";
  if (!isAllowedPath(path) || issuesTokens) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const targetPath = `/api/${path.map(encodeURIComponent).join("/")}`;
  const search = new URL(request.url).search;
  const method = request.method;
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
  const contentType = request.headers.get("content-type");
  const csrfToken = request.headers.get("x-csrf-token");
  const cookie = request.headers.get("cookie");

  const result = await fetchAsUser(request, `${targetPath}${search}`, {
    method,
    body,
    headers: {
      ...(contentType ? { "Content-Type": contentType } : {}),
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
  }).catch(() => null);
  if (!result) {
    return NextResponse.json({ message: "The lookbook is not reachable right now. Try again." }, { status: 503 });
  }

  const { upstream, saveCookies } = result;
  const noBody = upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
  const payload = noBody ? null : await upstream.arrayBuffer();
  const response = new NextResponse(payload, {
    status: upstream.status,
    headers: noBody ? undefined : { "Content-Type": upstream.headers.get("content-type") || "application/json" },
  });
  await saveCookies(response);
  // A changed name or photo must also show on the shop, which keeps a copy in the shared login.
  if (upstream.ok && method !== "GET" && path.slice(0, 3).join("/") === "v1/community/me" && payload) {
    await updateSharedUser(request, response, payload);
  }
  for (const value of upstream.headers.getSetCookie?.() ?? []) {
    response.headers.append("Set-Cookie", rewriteSetCookie(value));
  }
  return response;
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
