import axios, { AxiosHeaders, type AxiosRequestConfig } from "axios";
import { enqueueMutation, putCachedEntity, deleteCachedEntity } from "./offlineSyncEngine";

export { enqueueMutation, putCachedEntity, deleteCachedEntity };

const AUTH_KEYS = ["farm_ai_token", "auth_token", "token", "access_token"];
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const AI_REQUEST_TIMEOUT_MS = 60_000;
const AI_LONG_ENDPOINTS = ["/assistant/chat", "/pathology/diagnose", "/soil/ocr"];

let authTokenProvider: (() => Promise<string | null>) | null = null;
let unauthorizedListener: (() => void) | null = null;
let lastUnauthorizedAt = 0;
const AUTH_ENDPOINTS = ["/auth/login", "/auth/register", "/auth/clerk-sync", "/auth/logout"];

export function setAuthTokenProvider(provider: (() => Promise<string | null>) | null): void {
  authTokenProvider = provider;
}

/** Called once when the server rejects a saved token, so the app can ask for a new login. */
export function setUnauthorizedListener(listener: (() => void) | null): void {
  unauthorizedListener = listener;
}

function notifyUnauthorized(url?: string): void {
  if (!unauthorizedListener) return;
  if (url && AUTH_ENDPOINTS.some((endpoint) => url.includes(endpoint))) return;
  const now = Date.now();
  if (now - lastUnauthorizedAt < 3000) return;
  lastUnauthorizedAt = now;
  unauthorizedListener();
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  for (const key of AUTH_KEYS) {
    const value = window.localStorage.getItem(key);
    if (value?.trim()) return value.trim();
  }
  return null;
}

export class HttpError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export const apiClient = axios.create({
  timeout: DEFAULT_REQUEST_TIMEOUT_MS,
  withCredentials: true,
});

apiClient.interceptors.request.use(async (config) => {
  config.withCredentials = true;
  const headers = AxiosHeaders.from(config.headers);
  const clerkToken = authTokenProvider ? await authTokenProvider().catch(() => null) : null;
  const token = clerkToken || getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!headers.has("Content-Type") && !(config.data instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  config.headers = headers;

  const urlPath = (config.url || "").split("?")[0];
  if (AI_LONG_ENDPOINTS.some((aiPath) => urlPath.endsWith(aiPath))) {
    config.timeout = AI_REQUEST_TIMEOUT_MS;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    if (axios.isAxiosError(error)) {
      const status = error.response?.status ?? 0;
      const data = error.response?.data as
        | { error?: unknown; message?: unknown; code?: unknown }
        | undefined;
      const nested =
        data?.error && typeof data.error === "object"
          ? (data.error as { code?: unknown; message?: unknown })
          : undefined;
      const message =
        (typeof data?.error === "string" && data.error) ||
        (typeof nested?.message === "string" && nested.message) ||
        (typeof data?.message === "string" && data.message) ||
        error.message ||
        (status ? `Request failed (${status})` : "Network error");
      const code =
        (typeof nested?.code === "string" && nested.code) ||
        (typeof data?.code === "string" && data.code) ||
        error.code;
      if (status === 401) notifyUnauthorized(error.config?.url);
      return Promise.reject(new HttpError(message, status, code));
    }
    return Promise.reject(error);
  },
);

export function isNetworkError(err: unknown): boolean {
  if (axios.isCancel(err)) return false;
  if (err instanceof DOMException && err.name === "AbortError") return false;
  if (err instanceof HttpError) return err.status === 0;
  return true;
}

export async function request<T>(
  base: string,
  endpoint: string,
  config: Omit<AxiosRequestConfig, "url" | "signal"> & { signal?: AbortSignal | null } = {},
): Promise<T> {
  const { signal, ...rest } = config;
  const res = await apiClient.request<T>({
    ...rest,
    url: `${base}${endpoint}`,
    signal: signal ?? undefined,
  });
  return res.data;
}

export function buildQuery(params?: Record<string, string | number | undefined>): string {
  if (!params) return "";
  const q = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== "") q.set(key, String(val));
  }
  const str = q.toString();
  return str ? `?${str}` : "";
}

export const makeTempId = (prefix: string) =>
  `temp_${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

export async function runWithOfflineFallback<T>(
  onlineCall: () => Promise<T>,
  offlineFallback: () => Promise<T>,
  skipOfflineQueue?: boolean,
): Promise<T> {
  try {
    return await onlineCall();
  } catch (err) {
    if (!skipOfflineQueue && isNetworkError(err)) {
      return await offlineFallback();
    }
    throw err;
  }
}
