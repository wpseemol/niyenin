export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`/api/backend/${path.replace(/^\//, "")}`, {
    ...init,
    headers,
    credentials: "include",
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; code?: string };
  if (!res.ok) {
    const error = new Error(data.message || "Request failed") as Error & { code?: string; status?: number };
    error.code = data.code;
    error.status = res.status;
    throw error;
  }
  return data;
}

export async function fetchCsrf() {
  const res = await fetch("/api/backend/csrf", { credentials: "include" });
  const data = (await res.json()) as { csrfToken?: string };
  if (!data.csrfToken) throw new Error("Could not start a secure login");
  return data.csrfToken;
}
