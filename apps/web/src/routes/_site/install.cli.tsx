import { createFileRoute } from "@tanstack/react-router";
import { TerminalIcon } from "lucide-react";

import { Logo } from "@repo/ui/components/logo";

import { SectionAction } from "#/components/site/section-action.tsx";
import { LandingPage, Showcase, TitleChip } from "#/components/site/sections.tsx";
import { Hero } from "#/components/site/site-page.tsx";
import { InstallPromptButton } from "#/components/ui/copy-button.tsx";
import { installCli, installCliDoc } from "#/content/install.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { headingId } from "#/lib/doc.ts";

const SETUP_HREF = `#${headingId(installCli.setup.docHeading)}`;

const CliPage = () => (
  <LandingPage
    landing={installCli}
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
            for your coding{" "}
            <span className="whitespace-nowrap">
              agent
              <TitleChip tone="terminal">
                <TerminalIcon strokeWidth={2.5} />
              </TitleChip>
            </span>
          </>
        }
        lead="Skills and the `vg` CLI that let Claude Code, Codex and Cursor scaffold, art-direct, add multiplayer to and deploy a game."
        actions={
          <>
            <InstallPromptButton />
            <SectionAction action={{ href: SETUP_HREF, label: "See how it works" }} />
          </>
        }
      />
    }
    showcase={<Showcase ask="Show me some games built on Vibedgames" used="Ran vg games browse" />}
  />
);

export const Route = createFileRoute("/_site/install/cli")({
  component: CliPage,
  head: () => docHead(installCliDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(installCliDoc) } },
});
