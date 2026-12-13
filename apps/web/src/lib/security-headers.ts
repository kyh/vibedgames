const BASELINE = {
  "content-security-policy": "frame-ancestors 'none'",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

const HSTS = { "strict-transport-security": "max-age=63072000; includeSubDomains" };

/**
 * The headers every response of the web Worker carries.
 *
 * Nothing may frame the web host: a game on `{slug}.vibedgames.com` is
 * same-site with it, so a framed page would arrive with the session cookie.
 * HSTS covers every subdomain, all of which serve valid TLS, but is never
 * preloaded; it only goes out over HTTPS, where browsers honour it.
 */
export const securityHeaders = (url: URL) =>
  new Headers(url.protocol === "https:" ? { ...BASELINE, ...HSTS } : BASELINE);
