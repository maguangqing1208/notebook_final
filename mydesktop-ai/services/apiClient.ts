import { beginBrandActivity } from './brandActivity';
function resolveApiBase(): string {
  const configured = (import.meta.env.VITE_AI_API_BASE_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (import.meta.env.DEV) return ""; // Vite same-origin /api proxy; one backend-port setting.
  if (typeof window !== "undefined" && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
    return window.location.origin;
  }
  return "";
}

const apiBase = resolveApiBase();

const AUTH_TOKEN_KEY = "auth_access_token";
const REFRESH_TOKEN_KEY = "auth_refresh_token";

export class ApiHttpError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
    this.payload = payload;
  }
}

async function parseJsonOrThrow<T>(response: Response, path: string): Promise<T> {
  const raw = await response.text();
  const contentType = (response.headers.get("content-type") || "").toLowerCase();

  if (!response.ok) {
    let message = raw || `Request failed with ${response.status}`;
    let parsedPayload: unknown = null;
    try {
      const parsed = JSON.parse(raw) as { error?: unknown; message?: unknown };
      parsedPayload = parsed;
      if (typeof parsed.error === "string" && parsed.error.trim()) message = parsed.error.trim();
      else if (typeof parsed.message === "string" && parsed.message.trim()) message = parsed.message.trim();
    } catch {
      // Keep raw fallback.
    }
    throw new ApiHttpError(message, response.status, parsedPayload);
  }

  if (!contentType.includes("application/json")) {
    const rawTrimmed = raw.trim().toLowerCase();
    if (rawTrimmed.startsWith("<!doctype") || rawTrimmed.startsWith("<html")) {
      throw new Error(
        `API ${path} returned HTML instead of JSON. Please set VITE_AI_API_BASE_URL to your backend URL before building mobile APK.`
      );
    }
    throw new Error(`API ${path} returned unexpected content type: ${contentType || "unknown"}`);
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`API ${path} returned invalid JSON`);
  }
}

export function getAuthToken(): string {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthToken(token: string): void {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors; keep in-memory behavior resilient.
  }
}

export function getRefreshToken(): string {
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setRefreshToken(token: string): void {
  try {
    if (token) {
      window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors; keep in-memory behavior resilient.
  }
}

export async function apiPost<T>(path: string, body: Record<string, unknown>, withAuth = false, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (withAuth) {
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const done = (path.startsWith("/api/ai/") || path === "/api/registry/search" && body.ask === true) ? beginBrandActivity() : () => {};
  try {
    const response = await fetch(`${apiBase}${path}`, {method:"POST",headers,body:JSON.stringify(body),signal});
    const result=await parseJsonOrThrow<T>(response,path);
    if(path.startsWith('/api/registry/assets')||path.startsWith('/api/registry/archives'))window.dispatchEvent(new Event('athelenena-storage-changed'));
    return result;
  } catch(e) { if(e instanceof ApiHttpError&&e.status===413&&/storage quota/i.test(e.message)) window.dispatchEvent(new Event('athelenena-storage-quota')); throw e; } finally { done(); }
}

export async function apiGet<T>(path: string, withAuth = false): Promise<T> {
  const headers: Record<string, string> = {};
  if (withAuth) {
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${apiBase}${path}`, { method: "GET", headers });
  return parseJsonOrThrow<T>(response, path);
}
