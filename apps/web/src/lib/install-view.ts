import { HTML, negotiate, parseAccept } from "#/lib/content-negotiation.ts";

/** User agents of AI crawlers and assistants' fetchers, which get the agent markdown whatever they accept. */
export const AI_BOT_UA =
  /(?:ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|GPTBot|ChatGPT-User|OAI-SearchBot|PerplexityBot|Perplexity-User|Google-CloudVertexBot|Gemini-Deep-Research|meta-externalagent|meta-externalfetcher|MistralAI-User|DuckAssistBot|cohere-ai|YouBot|Bytespider|CCBot)/iu;

const namesHtml = (accept: string | null) =>
  parseAccept(accept).some(
    ({ q, subtype, type }) => type === "text" && subtype === "html" && q > 0,
  );

/**
 * What `/install` answers: the install page (at `/install/cli`) only to a client that names `text/html`
 * and wins it, which a browser does and an agent's fetcher or `curl` need not;
 * a 406 to one that refuses both representations; the agent markdown otherwise.
 */
export const installView = (request: Request) => {
  const accept = request.headers.get("accept");
  const negotiation = negotiate(accept);

  if (negotiation.kind === "not-acceptable") {
    return "not-acceptable";
  }

  const page =
    negotiation.kind === "match" &&
    negotiation.type === HTML &&
    namesHtml(accept) &&
    !AI_BOT_UA.test(request.headers.get("user-agent") ?? "");

  return page ? "page" : "markdown";
};
