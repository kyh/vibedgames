import { HTML, mergeHeaders, negotiate } from "@/lib/content-negotiation";
import installMd from "@/lib/install.md?raw";

/**
 * `/install`, `/llms.txt` and the AI-crawler view of `/` all serve the same
 * markdown. Callers that reach it through content negotiation pass their own
 * `Vary` — see `lib/content-negotiation`.
 */
export const installResponse = (init: ResponseInit = {}) =>
  new Response(installMd, {
    ...init,
    headers: mergeHeaders(
      { "Cache-Control": "public, max-age=300", "Content-Type": "text/markdown; charset=utf-8" },
      init.headers,
    ),
  });

/** User agents of AI crawlers and assistants' fetchers, which get the agent markdown whatever they accept. */
export const AI_BOT_UA =
  /(?:ClaudeBot|Claude-User|Claude-SearchBot|GPTBot|ChatGPT-User|OAI-SearchBot)/iu;

/**
 * Whether a request for `/install` gets the HTML page: only a client that asked
 * for HTML by name, which a browser does and an agent's fetcher or `curl` need
 * not. Everything else keeps the markdown the install prompt points agents at.
 */
export const wantsInstallPage = (request: Request) => {
  const negotiation = negotiate(request.headers.get("accept"));

  return (
    negotiation.kind === "match" &&
    negotiation.type === HTML &&
    !AI_BOT_UA.test(request.headers.get("user-agent") ?? "")
  );
};
