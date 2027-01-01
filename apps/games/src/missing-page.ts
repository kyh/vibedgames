import { escapeAttr } from "./share-meta.ts";

const SITE = "https://www.vibedgames.com";

const CSP = [
  "default-src 'none'",
  `img-src ${SITE}`,
  "style-src 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const STYLE = `
:root { color-scheme: dark; }
* { box-sizing: border-box; margin: 0; }
body { min-height: 100svh; display: grid; place-items: center; padding: 80px 24px; background: oklch(0.182 0 0) url("${SITE}/bg.webp") 0 0 / 10px; color: oklch(0.985 0 0); font: 14px/1.625 ui-sans-serif, system-ui, sans-serif; text-align: center; -webkit-font-smoothing: antialiased; }
main { max-width: 384px; }
.cartridge { position: relative; display: block; width: 80px; height: 54.65px; margin: 0 auto; }
.cartridge img { display: block; width: 100%; height: 100%; }
.label { position: absolute; top: 8.37px; left: 5.35px; width: 72.09px; height: 40.55px; display: grid; place-items: center; border-radius: 1.4px; background: linear-gradient(oklch(0.269 0 0), oklch(0.145 0 0)); color: rgb(255 255 255 / 0.7); }
h1 { margin-top: 20px; font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -0.025em; }
p { margin-top: 8px; color: oklch(0.686 0 0); text-wrap: balance; overflow-wrap: anywhere; }
nav { margin-top: 24px; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
a { display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border-radius: 999px; background: oklch(0.275 0 0); color: inherit; font-size: 13px; font-weight: 500; text-decoration: none; transition: background-color 150ms, scale 150ms; }
a:hover { background: oklch(0.315 0 0); }
a:active { scale: 0.97; }
a:focus-visible { outline: 2px solid oklch(0.722 0 0); outline-offset: 2px; }
a:first-child { background: #fff; color: oklch(0.159 0 0); }
a:first-child:hover { background: rgb(255 255 255 / 0.9); }
`;

const GAMEPAD = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 11h4M8 9v4M15 12h.01M18 10h.01M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258q-.01-.075-.017-.151A4 4 0 0 0 17.32 5"/></svg>`;

interface Way {
  href: string;
  label: string;
}

interface MissingPage {
  title: string;
  text: string;
  /** The ways out, the best one first. */
  ways: Way[];
}

const DISCOVER = { href: `${SITE}/discover`, label: "Discover games" };

/** No game answers to this host: never made, deleted, or not deployed yet. */
export const missingGame = (host: string) =>
  ({
    text: `There’s nothing to play at ${host}. The game may have been taken down, or isn’t live yet.`,
    title: "No game here",
    ways: [DISCOVER, { href: `${SITE}/build`, label: "Build your own" }],
  }) satisfies MissingPage;

/** The game is there, but it has no page at this path. */
export const missingPath = (game: string) =>
  ({
    text: `${game} has no page at this address.`,
    title: "Page not found",
    ways: [{ href: "/", label: `Play ${game}` }, DISCOVER],
  }) satisfies MissingPage;

/**
 * The 404 a person sees on a game's host: the web app's `DeadEnd` by hand,
 * since this Worker serves no app. The links leave any frame the game is in,
 * because the site refuses to be framed.
 */
export const missingPageResponse = ({ text, title, ways }: MissingPage, frameAncestors: string) => {
  const links = ways.map(
    ({ href, label }) => `<a href="${escapeAttr(href)}" target="_top">${escapeAttr(label)}</a>`,
  );

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#000000">
<title>${escapeAttr(title)} — Vibedgames</title>
<link rel="icon" href="${SITE}/favicon/favicon.svg" type="image/svg+xml">
<style>${STYLE}</style>
</head>
<body>
<main>
<span class="cartridge" aria-hidden="true"><img src="${SITE}/cartridge/shell.webp" alt=""><span class="label">${GAMEPAD}</span></span>
<h1>${escapeAttr(title)}</h1>
<p>${escapeAttr(text)}</p>
<nav aria-label="Ways out">${links.join("")}</nav>
</main>
</body>
</html>
`;

  return new Response(html, {
    headers: {
      "cache-control": "no-store",
      "content-security-policy": `${CSP}; ${frameAncestors}`,
      "content-type": "text/html; charset=utf-8",
      vary: "accept",
      "x-content-type-options": "nosniff",
    },
    status: 404,
  });
};
