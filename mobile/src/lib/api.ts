import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { storage } from './storage';

const KEYS = {
  server: 'cnx.server',
  access: 'cnx.access',
  accessExpires: 'cnx.accessExpires',
  refresh: 'cnx.refresh',
} as const;

export type Tokens = {
  accessToken: string;
  expiresAtUtc: string;
  refreshToken?: string | null;
  refreshExpiresAtUtc?: string | null;
  mustChangePassword?: boolean;
};

/** Error with the server's explanation (ProblemDetails.detail) so screens can show it as-is. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public title?: string) {
    super(message);
  }
}

/**
 * Server the app talks to unless the user changes it on the sign-in screen. Builds set EXPO_PUBLIC_API_URL (scripts/build-apk.ps1
 * points the APK at the live site); local development falls back to app.json's extra.apiUrl (localhost).
 */
const defaultServer = (): string => {
  const fromConfig = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl;
  return (process.env.EXPO_PUBLIC_API_URL || fromConfig || 'http://localhost:5080').replace(/\/+$/, '');
};

/**
 * A server saved on the phone that a release build must not use: plain http, or a local/private address (a developer's
 * PC). It survives app updates, so an address typed once while testing kept every later APK away from the live site
 * ("Can't reach the server") even though the build had the right one. Development builds keep any address.
 */
const unusableInRelease = (url: string): boolean => {
  if (__DEV__) return false;
  const m = /^(https?):\/\/([^/:]+)/i.exec(url.trim());
  if (!m) return true;
  const [, scheme, host] = m;
  if (scheme.toLowerCase() !== 'https') return true;
  return /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?$)/i.test(host) || host.endsWith('.local');
};

let server: string | null = null;
let access: string | null = null;
let accessExpires = 0;
let refresh: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSessionEnded: (() => void) | null = null;

export const session = {
  async load() {
    // One parallel round of keychain reads instead of four in a row: this is on the launch path.
    const [s, a, exp, r] = await Promise.all([storage.get(KEYS.server), storage.get(KEYS.access), storage.get(KEYS.accessExpires), storage.get(KEYS.refresh)]);
    if (s && unusableInRelease(s)) {
      // Forget it, and the session made with it: those tokens belong to another server.
      await Promise.all([storage.remove(KEYS.server), storage.remove(KEYS.access), storage.remove(KEYS.accessExpires), storage.remove(KEYS.refresh)]);
      server = defaultServer();
      access = null;
      accessExpires = 0;
      refresh = null;
      return { hasSession: false };
    }
    server = s ?? defaultServer();
    access = a;
    accessExpires = Number(exp ?? 0);
    refresh = r;
    return { hasSession: !!refresh || !!access };
  },
  get server() {
    return server ?? defaultServer();
  },
  async setServer(url: string) {
    server = url.trim().replace(/\/+$/, '');
    if (unusableInRelease(server)) server = defaultServer();
    await storage.set(KEYS.server, server);
  },
  get refreshToken() {
    return refresh;
  },
  async save(t: Tokens) {
    access = t.accessToken;
    accessExpires = Date.parse(t.expiresAtUtc) || Date.now() + 10 * 60_000;
    await storage.set(KEYS.access, access);
    await storage.set(KEYS.accessExpires, String(accessExpires));
    if (t.refreshToken) {
      refresh = t.refreshToken;
      await storage.set(KEYS.refresh, refresh);
    }
  },
  async clear() {
    access = null;
    refresh = null;
    accessExpires = 0;
    await Promise.all([storage.remove(KEYS.access), storage.remove(KEYS.accessExpires), storage.remove(KEYS.refresh)]);
  },
  onEnded(cb: () => void) {
    onSessionEnded = cb;
  },
};

/**
 * Fire-and-forget request that wakes a sleeping server (hosting can stop the site after idle minutes, and its first
 * request then takes several seconds). Sent at launch, so the server starts while the splash plays or the user types.
 */
export function wakeServer() {
  fetchWithTimeout(`${session.server}/api/v1/ping`, { headers: { Accept: 'application/json' } }, 60_000).catch(() => undefined);
}

export const deviceInfo = () => ({
  deviceName: (Constants.deviceName ?? `${Platform.OS} device`).slice(0, 100),
  platform: Platform.OS,
});

async function parseError(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status}).`;
  let title: string | undefined;
  try {
    const body = await res.json();
    title = body?.title;
    if (body?.detail) message = body.detail;
    else if (body?.errors) message = Object.values(body.errors as Record<string, string[]>).flat().join(' ');
    else if (title) message = title;
  } catch {
    /* not JSON */
  }
  if (res.status === 402) message = 'This feature is not included in your company’s plan.';
  if (res.status === 403 && !title) message = 'You don’t have permission for this.';
  if (res.status === 429) message = 'Too many attempts. Please wait a minute and try again.';
  return new ApiError(res.status, message, title);
}

/**
 * fetch with a time limit. Mobile networks (and a hosting server waking up) can leave a request open forever, which
 * kept screens on their loading placeholders with no way out; after the limit the request fails and the screen shows
 * "Couldn't load this" with Try again. A caller's own abort signal still works.
 */
const TIMEOUT_MS = 25_000;
const UPLOAD_TIMEOUT_MS = 120_000;
export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const outer = init.signal;
  const forward = () => ctrl.abort();
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else outer.addEventListener('abort', forward);
  }
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', forward);
  }
}

/** Exchanges the refresh token for new tokens. Concurrent callers share one request. */
async function renew(): Promise<boolean> {
  if (!refresh) return false;
  refreshing ??= (async () => {
    try {
      const res = await fetchWithTimeout(`${session.server}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
      });
      if (!res.ok) return false;
      await session.save((await res.json()) as Tokens);
      return true;
    } catch {
      return false; // offline: keep the session, the request will fail with a network error
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; auth?: boolean; signal?: AbortSignal };

/** Authorization header for requests made outside `api()` (file downloads), renewing the token first when it is about to expire. */
export async function authHeaders(): Promise<Record<string, string>> {
  if (refresh && (!access || Date.now() > accessExpires - 30_000)) await renew();
  return access ? { Authorization: `Bearer ${access}` } : {};
}

/**
 * JSON API call with the signed-in user's token. A `FormData` body is sent as multipart (file uploads); anything else
 * as JSON. Errors arrive as ApiError with the server's explanation.
 */
export async function api<T = unknown>(path: string, { method = 'GET', body, auth = true, signal }: Options = {}): Promise<T> {
  const multipart = typeof FormData !== 'undefined' && body instanceof FormData;
  const send = async () => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
    if (auth && access) headers.Authorization = `Bearer ${access}`;
    const payload = body === undefined ? undefined : multipart ? (body as FormData) : JSON.stringify(body);
    return fetchWithTimeout(`${session.server}${path}`, { method, headers, body: payload, signal }, multipart ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS);
  };

  // Renew a little before expiry, so requests don't bounce off a 401 first.
  if (auth && refresh && (!access || Date.now() > accessExpires - 30_000)) await renew();

  let res: Response;
  try {
    res = await send();
  } catch {
    if (signal?.aborted) throw new ApiError(0, 'Cancelled.');
    throw new ApiError(0, 'Can’t reach the server or it is taking too long. Check your internet connection and try again.');
  }
  if (res.status === 401 && auth) {
    if (await renew()) {
      res = await send();
    } else {
      await session.clear();
      onSessionEnded?.();
      throw new ApiError(401, 'Your session has ended. Please sign in again.');
    }
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
