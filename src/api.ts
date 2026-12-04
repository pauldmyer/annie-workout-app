// Thin fetch layer for /api. Same-origin, cookie-based (the session cookie is HttpOnly, so
// JavaScript never sees it). Every call sends JSON, which the server requires for changes.

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly body?: unknown) {
    super(message);
  }
}

let onSignedOut: (() => void) | null = null;
/** Called when any request comes back 401 (session expired or signed out elsewhere). */
export function whenSignedOut(fn: () => void) { onSignedOut = fn; }

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError(0, 'No connection. Check your Wi-Fi and try again.');
  }
  const text = await res.text();
  let data: unknown = undefined;
  try { data = text ? JSON.parse(text) : undefined; } catch { /* not JSON */ }
  if (res.status === 401 && !path.startsWith('/api/auth/')) onSignedOut?.();
  if (!res.ok) {
    const msg = (data as { error?: string } | undefined)?.error ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, msg, data);
  }
  return data as T;
}
