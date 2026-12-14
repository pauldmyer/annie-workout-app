// The security headers every answer carries: on Vercel (scripts/vercel/output.mjs → config.json routes)
// and in `vite preview` (vite.config.ts), so the production-build tests run under the same policy.

/**
 * Security headers on every answer, the app and /api alike (Dec 14 2026, security sweep).
 * The Content-Security-Policy lists the only places the app loads from: itself; Annie's form videos
 * (Vercel Blob: played from *.public.blob.vercel-storage.com, uploaded through vercel.com/api/blob);
 * and YouTube demo links (youtube-nocookie embeds). Inline style attributes are allowed (React's
 * style={…}); inline scripts aren't. No other site may show the app in a frame (clickjacking).
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob: https://*.public.blob.vercel-storage.com",
  "connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com",
  'frame-src https://www.youtube-nocookie.com',
  "font-src 'self' data:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
export const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  // The timer keeps the screen awake (screen-wake-lock), so that one stays allowed.
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
};
