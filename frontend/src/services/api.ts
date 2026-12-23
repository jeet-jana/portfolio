// Leave VITE_API_URL empty to call the same origin (dev proxy, or a Vercel rewrite in production).
const BASE: string = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export const UNAUTHORIZED = "portfolio:unauthorized";

export class ApiError extends Error {
  constructor(message: string, public status: number, public errors: Record<string, string> = {}) {
    super(message);
  }
}

export const assetUrl = (url: string) => (url.startsWith("/") ? BASE + url : url);

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { "X-Requested-With": "portfolio-admin" };
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method, headers, credentials: "include",
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && path !== "/api/auth/login") window.dispatchEvent(new Event(UNAUTHORIZED));
    throw new ApiError(data?.detail ?? `Request failed (${response.status})`, response.status, data?.errors);
  }
  if (data === null) throw new ApiError("The server sent an unexpected response.", response.status);
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
  upload: <T>(path: string, field: string, files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append(field, f));
    return request<T>("POST", path, form);
  },
};
