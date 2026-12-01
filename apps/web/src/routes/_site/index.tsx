import { createFileRoute } from "@tanstack/react-router";

import { motion } from "motion/react";

import { gameSearchSchema } from "#/components/game/data.ts";
import { gameChromeMotion, useGameChromeHidden } from "#/components/game/game-chrome.tsx";
import { PlayView } from "#/components/game/play-view.tsx";
import { TextFallback } from "#/components/site/text-fallback.tsx";
import { homeDoc } from "#/content/home.ts";
import {
  MARKDOWN,
  markdownResponse,
  negotiate,
  notAcceptableResponse,
  VARY,
} from "#/lib/content-negotiation.ts";
import { docToMarkdown } from "#/lib/doc.ts";
import { docHead } from "#/lib/doc-route.ts";
import { installResponse } from "#/lib/install-response.ts";

const AI_BOT_UA = /(?:ClaudeBot|Claude-User|Claude-SearchBot|GPTBot|ChatGPT-User|OAI-SearchBot)/iu;

const HOME_VARY = `${VARY}, User-Agent`;

const HOME_HEADERS = {
  Link: [
    '</openapi.json>; rel="service-desc"; type="application/openapi+json"',
    '</docs>; rel="service-doc"',
    '</.well-known/api-catalog>; rel="api-catalog"',
  ].join(", "),
  Vary: HOME_VARY,
};

const PlayPage = () => {
  const gameChromeHidden = useGameChromeHidden();

  return (
    <>
      <TextFallback
        doc={homeDoc}
        note="This page normally embeds a playable game, which needs JavaScript. Everything below works without it."
      />
      <motion.header
        {...gameChromeMotion(gameChromeHidden)}
        className="fixed bottom-16 left-0 z-10 flex max-h-full max-w-dvw flex-col px-4 sm:w-96"
      >
        <PlayView />
      </motion.header>
    </>
  );
};

export const Route = createFileRoute("/_site/")({
  component: PlayPage,
  head: () => docHead(homeDoc),
  headers: () => HOME_HEADERS,
  server: {
    handlers: {
      GET: ({ request, next }) => {
        const negotiation = negotiate(request.headers.get("accept"));

        if (negotiation.kind === "not-acceptable") {
          return notAcceptableResponse(request);
        }

        const ua = request.headers.get("user-agent") ?? "";

        if (AI_BOT_UA.test(ua)) {
          return installResponse({ headers: HOME_HEADERS });
        }

        if (negotiation.kind === "match" && negotiation.type === MARKDOWN) {
          return markdownResponse(docToMarkdown(homeDoc), { headers: HOME_HEADERS });
        }

        return next();
      },
    },
  },
  validateSearch: gameSearchSchema,
});
