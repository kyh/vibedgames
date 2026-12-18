import { createFileRoute } from "@tanstack/react-router";
import { TerminalIcon } from "lucide-react";

import { Logo } from "@repo/ui/components/logo";

import {
  CopyPill,
  Hero,
  LandingPage,
  PILL_PRIMARY,
  PILL_SECONDARY,
  Showcase,
  TitleChip,
} from "#/components/site/landing.tsx";
import { installCli, installCliDoc } from "#/content/install.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { headingId } from "#/lib/doc.ts";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { PASTE_IN_AGENT_TOAST } from "#/lib/use-copy-to-clipboard.ts";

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
              <TitleChip className="bg-foreground text-background">
                <Logo />
              </TitleChip>
            </span>
            <br />
            for your coding{" "}
            <span className="whitespace-nowrap">
              agent
              <TitleChip className="bg-[#2f9e5b] text-white">
                <TerminalIcon strokeWidth={2.5} />
              </TitleChip>
            </span>
          </>
        }
        lead="Skills and the `vg` CLI that let Claude Code, Codex and Cursor scaffold, art-direct, add multiplayer to and deploy a browser game."
        actions={
          <>
            <CopyPill
              text={INSTALL_PROMPT}
              label="Copy install prompt"
              copiedLabel="Paste it in your agent"
              toast={PASTE_IN_AGENT_TOAST}
              className={PILL_PRIMARY}
            />
            <a href={SETUP_HREF} className={PILL_SECONDARY}>
              See how it works
            </a>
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
