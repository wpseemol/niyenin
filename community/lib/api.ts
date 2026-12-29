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

/** Multipart upload with a progress percentage. `fetch` cannot report upload progress. */
export function uploadApi<T>(path: string, body: FormData, onProgress: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/backend/${path.replace(/^\//, "")}`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let data: (T & { message?: string }) | null = null;
      try {
        data = JSON.parse(xhr.responseText) as T & { message?: string };
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data) {
        onProgress(100);
        resolve(data);
        return;
      }
      reject(new Error(data?.message || "Upload failed"));
    };
    xhr.onerror = () => reject(new Error("Upload failed"));
    xhr.send(body);
  });
}

export async function fetchCsrf() {
  const res = await fetch("/api/backend/csrf", { credentials: "include" });
  const data = (await res.json()) as { csrfToken?: string };
  if (!data.csrfToken) throw new Error("Could not start a secure login");
  return data.csrfToken;
}
