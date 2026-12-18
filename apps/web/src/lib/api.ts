import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import type { PaginationMeta } from '@scanzaa/shared';
import { publicEnv } from './env';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** On a 401 that refresh can't fix, reject instead of sending the browser to /login. */
    skipAuthRedirect?: boolean;
    /** Internal: this request already went through one refresh + retry. */
    _retried?: boolean;
  }
}

/** API error envelope: { success: false, error: { code, message, details?, requestId } }. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type ErrorBody = {
  success: false;
  error: { code: string; message: string; details?: unknown; requestId?: string };
};
type SuccessBody<T> = { success: true; data: T; meta?: PaginationMeta };

function toApiError(err: unknown): unknown {
  if (!axios.isAxiosError(err)) return err;
  const body = (err as AxiosError<ErrorBody>).response?.data;
  if (body?.error) {
    return new ApiError(
      body.error.message,
      err.response!.status,
      body.error.code,
      body.error.details,
      body.error.requestId,
    );
  }
  if (err.code === 'ECONNABORTED')
    return new ApiError('The request timed out. Please try again.', 0, 'TIMEOUT');
  if (!err.response)
    return new ApiError('Can’t reach the server. Check your connection.', 0, 'NETWORK_ERROR');
  return new ApiError('Something went wrong. Please try again.', err.response.status, 'HTTP_ERROR');
}

/** A human message for any thrown value (used by toast.error / toast.promise). */
export function getErrorMessage(err: unknown): string {
  const e = toApiError(err);
  if (e instanceof ApiError || e instanceof Error) return e.message;
  return 'Something went wrong. Please try again.';
}

/** Axios bound to the API: cookies on every request (scanzaa_at / scanzaa_rt are httpOnly). */
export const api = axios.create({
  baseURL: publicEnv.apiUrl,
  withCredentials: true,
  timeout: 20_000,
});

// ---------- 401 → refresh once → retry ----------

let refreshing: Promise<boolean> | null = null;

/**
 * POST /auth/refresh, single-flight: concurrent 401s (and the socket's auth:expired) share one call,
 * so the refresh token is rotated once rather than raced.
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= api
    .post('/auth/refresh', undefined, { skipAuthRedirect: true, _retried: true })
    .then(() => true)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** /public/kiosk: the device cookie is its credential; a 401 there means "pair again", not "sign in". */
const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout', '/public/kiosk'];

export function redirectToLogin() {
  if (typeof window === 'undefined') return;
  const { pathname, search } = window.location;
  if (pathname.startsWith('/login')) return;
  window.location.assign(`/login?next=${encodeURIComponent(pathname + search)}`);
}

api.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error)) throw error;
  const config = error.config as InternalAxiosRequestConfig | undefined;
  const status = error.response?.status;
  const url = config?.url ?? '';

  if (status === 401 && config && !config._retried && !NO_REFRESH.some((p) => url.startsWith(p))) {
    if (await refreshSession()) {
      return api.request({ ...config, _retried: true });
    }
    if (!config.skipAuthRedirect) redirectToLogin();
  }
  throw toApiError(error);
});

// ---------- typed helpers: unwrap { success, data } ----------

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return (await api.get<SuccessBody<T>>(url, config)).data.data;
}

/** For list endpoints that return { data, meta }. */
export async function apiGetPage<T>(
  url: string,
  config?: AxiosRequestConfig,
): Promise<{ data: T[]; meta: PaginationMeta }> {
  const body = (await api.get<SuccessBody<T[]>>(url, config)).data;
  return { data: body.data, meta: body.meta! };
}

export async function apiPost<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  return (await api.post<SuccessBody<T>>(url, body, config)).data.data;
}

export async function apiPatch<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  return (await api.patch<SuccessBody<T>>(url, body, config)).data.data;
}

export async function apiPut<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  return (await api.put<SuccessBody<T>>(url, body, config)).data.data;
}

export async function apiDelete<T = null>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return (await api.delete<SuccessBody<T>>(url, config)).data.data;
}
