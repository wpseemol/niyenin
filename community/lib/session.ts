import { encode, getToken, type JWT } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";
import { backendFetch, clientHeaders, cookieOptions } from "@/lib/serverApi";
import type { SessionUser } from "@/lib/types";

/**
 * Two kinds of login:
 *
 * - Shared: customers. The same encrypted Auth.js cookie the storefront uses, so signing in or
 *   out on either site applies to both. Name, salt and payload must match `frontend/src/auth.ts`
 *   and `frontend/src/lib/sessionToken.ts`.
 * - Local: vendors and staff, who may not sign in on the storefront. Community-only cookies.
 *
 * A local login wins while it exists. Tokens never reach the browser's JavaScript.
 */
const LOCAL_ACCESS_COOKIE = "nyn_community_local_access";
const LOCAL_REFRESH_COOKIE = "nyn_community_local_refresh";

const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 365;
/** Same buffer as the storefront: refresh just before the 1 h access token ends. */
const ACCESS_TOKEN_TTL_MS = 55 * 60 * 1000;
/** Auth.js splits longer cookies into `name.0`, `name.1`, … at this size. */
const COOKIE_CHUNK_SIZE = 4096 - 160;

type Tokens = { accessToken: string; refreshToken: string };
type Session = Partial<Tokens> & { shared: JWT | null };

function authSecret() {
  return process.env.AUTH_SECRET?.trim() || null;
}

/** Parent domain (e.g. `.niyenin.com`) when the two sites run on different subdomains. */
function cookieDomain() {
  return process.env.AUTH_COOKIE_DOMAIN?.trim() || undefined;
}

function sharedCookie(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const secure = forwarded ? forwarded === "https" : request.nextUrl.protocol === "https:";
  const domain = cookieDomain();
  const name = domain
    ? "__Secure-niyenin.session-token"
    : `${secure ? "__Secure-" : ""}authjs.session-token`;
  return {
    name,
    options: {
      ...cookieOptions(SESSION_MAX_AGE_SEC),
      secure: name.startsWith("__Secure-") || process.env.NODE_ENV === "production",
      ...(domain ? { domain } : {}),
    },
  };
}

async function readShared(request: NextRequest): Promise<Session | null> {
  const secret = authSecret();
  if (!secret) return null;
  const { name } = sharedCookie(request);
  const token = await getToken({
    // Only the cookie: a Bearer header must never count as a login here.
    req: { headers: new Headers({ cookie: request.headers.get("cookie") ?? "" }) },
    secret,
    cookieName: name,
    salt: name,
  });
  if (!token || token.error || typeof token.refreshToken !== "string") return null;
  return {
    shared: token,
    refreshToken: token.refreshToken,
    accessToken: typeof token.accessToken === "string" ? token.accessToken : undefined,
  };
}

function readLocal(request: NextRequest): Session | null {
  const accessToken = request.cookies.get(LOCAL_ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(LOCAL_REFRESH_COOKIE)?.value;
  return accessToken || refreshToken ? { shared: null, accessToken, refreshToken } : null;
}

async function readSession(request: NextRequest) {
  return readLocal(request) ?? (await readShared(request));
}

function clearLocal(response: NextResponse) {
  response.cookies.set(LOCAL_ACCESS_COOKIE, "", cookieOptions(0));
  response.cookies.set(LOCAL_REFRESH_COOKIE, "", cookieOptions(0));
}

function writeLocal(response: NextResponse, tokens: Tokens) {
  response.cookies.set(LOCAL_ACCESS_COOKIE, tokens.accessToken, cookieOptions(60 * 60));
  response.cookies.set(LOCAL_REFRESH_COOKIE, tokens.refreshToken, cookieOptions(SESSION_MAX_AGE_SEC));
}

/** Writes the shared cookie (or removes it), including any chunks Auth.js left behind. */
function putShared(request: NextRequest, response: NextResponse, value: string | null) {
  const { name, options } = sharedCookie(request);
  const next = new Map<string, string>();
  if (value && value.length <= COOKIE_CHUNK_SIZE) next.set(name, value);
  else if (value) {
    for (let i = 0; i * COOKIE_CHUNK_SIZE < value.length; i += 1) {
      next.set(`${name}.${i}`, value.slice(i * COOKIE_CHUNK_SIZE, (i + 1) * COOKIE_CHUNK_SIZE));
    }
  }
  for (const cookie of request.cookies.getAll()) {
    const ours = cookie.name === name || cookie.name.startsWith(`${name}.`);
    if (ours && !next.has(cookie.name)) response.cookies.set(cookie.name, "", { ...options, maxAge: 0 });
  }
  for (const [key, part] of next) response.cookies.set(key, part, options);
}

async function writeShared(request: NextRequest, response: NextResponse, token: JWT) {
  const secret = authSecret();
  if (!secret) return;
  const { name } = sharedCookie(request);
  putShared(request, response, await encode({ token, secret, salt: name, maxAge: SESSION_MAX_AGE_SEC }));
}

/** Stores a fresh login: shared for customers, community-only for everyone else. */
export async function startSession(
  request: NextRequest,
  response: NextResponse,
  user: SessionUser & { id: string; email?: string | null; role: string },
  tokens: Tokens,
) {
  if (user.role !== "customer" || !authSecret()) {
    writeLocal(response, tokens);
    return;
  }
  clearLocal(response);
  await writeShared(request, response, {
    sub: user.id,
    name: `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim(),
    email: user.email,
    ...tokens,
    backendUser: user,
    accessTokenExpires: Date.now() + ACCESS_TOKEN_TTL_MS,
  });
}

/**
 * Copies a changed name or photo into the shared login, where the storefront reads it.
 * Run it after `saveCookies`: tokens that were just renewed are kept.
 */
export async function updateSharedUser(request: NextRequest, response: NextResponse, payload: ArrayBuffer) {
  if (readLocal(request)) return;
  let user: Record<string, unknown> | undefined;
  try {
    user = (JSON.parse(new TextDecoder().decode(payload)) as { user?: Record<string, unknown> }).user;
  } catch {
    return;
  }
  const { name } = sharedCookie(request);
  const renewed = response.cookies
    .getAll()
    .filter((cookie) => cookie.value && (cookie.name === name || cookie.name.startsWith(`${name}.`)));
  const source = renewed.length
    ? new NextRequest(request.url, {
        headers: { ...Object.fromEntries(request.headers), cookie: renewed.map((c) => `${c.name}=${c.value}`).join("; ") },
      })
    : request;
  const session = await readShared(source);
  if (!user || !session?.shared || session.shared.sub !== user.id) return;
  const current = (session.shared.backendUser ?? {}) as Record<string, unknown>;
  // Only fields the shop already keeps, so the cookie stays small.
  const next = Object.fromEntries(Object.keys(current).map((key) => [key, key in user ? user[key] : current[key]]));
  for (const key of ["avatar", "avatar_id", "avatar_preset"]) if (key in user) next[key] = user[key];
  await writeShared(request, response, {
    ...session.shared,
    name: `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim(),
    backendUser: next,
  });
}

/** Signs out everywhere in this browser: revokes each session in the API, then drops the cookies. */
export async function endSession(request: NextRequest, response: NextResponse) {
  const sessions = [readLocal(request), await readShared(request)];
  await Promise.all(
    sessions.map(async (session) => {
      if (!session) return;
      await backendFetch("/api/v1/community/auth/logout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        },
        body: JSON.stringify(session.refreshToken ? { refreshToken: session.refreshToken } : {}),
      }).catch(() => null);
    }),
  );
  clearLocal(response);
  putShared(request, response, null);
}

/**
 * Vendor and staff refresh tokens work once; using one twice revokes the login. Requests that
 * start together therefore share a single refresh, kept briefly for any that arrive just after.
 */
const refreshes = ((globalThis as { __nynRefreshes?: Map<string, Promise<Tokens | null>> }).__nynRefreshes ??=
  new Map());

/** New tokens, or `null` when the login is over. Throws when the API cannot answer. */
function refreshTokens(request: NextRequest, refreshToken: string): Promise<Tokens | null> {
  const running = refreshes.get(refreshToken);
  if (running) return running;
  const job = (async () => {
    const res = await backendFetch("/api/v1/community/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...clientHeaders(request) },
      body: JSON.stringify({ refreshToken }),
    });
    if (res.status >= 500 || res.status === 429) throw new Error("Could not refresh the session");
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<Tokens>;
    if (!data.accessToken) return null;
    return { accessToken: data.accessToken, refreshToken: data.refreshToken ?? refreshToken };
  })();
  refreshes.set(refreshToken, job);
  job.then(
    () => setTimeout(() => refreshes.delete(refreshToken), 30_000),
    () => refreshes.delete(refreshToken),
  );
  return job;
}

/**
 * Calls the API as the signed-in user and renews an expired access token once.
 * Run `saveCookies` on the response you return, so a renewed or ended login is stored.
 */
export async function fetchAsUser(request: NextRequest, path: string, init: RequestInit = {}) {
  const session = await readSession(request);
  let saveCookies = async (response: NextResponse) => response;

  const send = (accessToken?: string) => {
    const headers = new Headers(init.headers);
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    return backendFetch(path, { ...init, headers });
  };

  if (!session) return { upstream: await send(), saveCookies };

  let upstream = session.accessToken ? await send(session.accessToken) : null;
  if (upstream && upstream.status !== 401) return { upstream, saveCookies };

  const tokens = session.refreshToken ? await refreshTokens(request, session.refreshToken) : null;
  if (tokens) {
    upstream = await send(tokens.accessToken);
    saveCookies = async (response) => {
      if (session.shared) {
        await writeShared(request, response, {
          ...session.shared,
          ...tokens,
          accessTokenExpires: Date.now() + ACCESS_TOKEN_TTL_MS,
        });
      } else writeLocal(response, tokens);
      return response;
    };
    return { upstream, saveCookies };
  }

  // Signed out elsewhere or expired. Public pages still load, as a guest.
  saveCookies = async (response) => {
    if (session.shared) putShared(request, response, null);
    else clearLocal(response);
    return response;
  };
  const isRead = !init.method || init.method === "GET" || init.method === "HEAD";
  if (isRead || !upstream) upstream = await send();
  return { upstream, saveCookies };
}
