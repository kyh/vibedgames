import { createFileRoute } from "@tanstack/react-router";

import { Logo } from "@repo/ui/components/logo";

import { ClaudeIcon, CodexIcon, CursorIcon } from "#/components/ui/brand-icons.tsx";
import {
  CopyPill,
  Hero,
  LandingPage,
  PILL_PRIMARY,
  PILL_SECONDARY,
  Showcase,
  TitleChip,
} from "#/components/site/sections.tsx";
import { installMcp, installMcpDoc, MCP_URL } from "#/content/install.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { headingId } from "#/lib/doc.ts";

const SETUP_HREF = `#${headingId(installMcp.setup.docHeading)}`;

const URL_TOAST = "Copied the server URL. Add it to your client as a remote MCP server.";

const McpPage = () => (
  <LandingPage
    landing={installMcp}
    hero={
      <Hero
        title={
          <>
            A game{" "}
            <span className="whitespace-nowrap">
              studio
              <TitleChip>
                <Logo />
              </TitleChip>
            </span>
            <br />
            inside your{" "}
            <span className="whitespace-nowrap">
              agent
              <TitleChip tone="quiet">
                <ClaudeIcon className="text-claude" />
                <CodexIcon />
                <CursorIcon />
              </TitleChip>
            </span>
          </>
        }
        lead="The MCP server that lets ChatGPT, Claude, Codex and Cursor make game art and audio, playtest and deploy your game, with no shell needed."
        actions={
          <>
            <CopyPill
              text={MCP_URL}
              label="Copy server URL"
              copiedLabel="Copied"
              toast={URL_TOAST}
              className={PILL_PRIMARY}
            />
            <a href={SETUP_HREF} className={PILL_SECONDARY}>
              See how to connect
            </a>
          </>
        }
      />
    }
    showcase={
      <Showcase ask="Show me some games built on Vibedgames" used="Used vibedgames: games_browse" />
    }
    setupActions={
      <>
        <CopyPill
          text={MCP_URL}
          label="Copy server URL"
          copiedLabel="Copied"
          toast={URL_TOAST}
          className={PILL_PRIMARY}
        />
        <a href="/discover" className={PILL_SECONDARY}>
          Browse games
        </a>
      </>
    }
  />
);

export const Route = createFileRoute("/_site/install/mcp")({
  component: McpPage,
  head: () => docHead(installMcpDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(installMcpDoc) } },
});
