const BASELINE = {
  "content-security-policy": "frame-ancestors 'none'",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

const STORED_FILE = { ...BASELINE, "content-security-policy": "sandbox; frame-ancestors 'none'" };

const HSTS = { "strict-transport-security": "max-age=63072000; includeSubDomains" };

/**
 * The headers every response of the web Worker carries.
 *
 * Nothing may frame the web host: a game on `{slug}.vibedgames.com` is
 * same-site with it, so a framed page would arrive with the session cookie.
 * HSTS covers every subdomain, all of which serve valid TLS, but is never
 * preloaded; it only goes out over HTTPS, where browsers honour it.
 *
 * Anyone signed in chooses the bytes and type of a file under `/files/`, on the
 * host that holds the session cookie: `sandbox` keeps an SVG or a page there
 * from running script. It is set here because these headers replace a route's.
 */
export const securityHeaders = (url: URL) => {
  const headers = url.pathname.startsWith("/files/") ? STORED_FILE : BASELINE;

  return new Headers(url.protocol === "https:" ? { ...headers, ...HSTS } : headers);
};
