import { createFileRoute } from "@tanstack/react-router";
import { motion } from "motion/react";

import { Button } from "@repo/ui/components/button";

import { buildDoc } from "#/content/build.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { HeroTitle } from "#/components/site/site-page.tsx";
import { OfferingsHand, OfferingsPile } from "#/components/site/offerings.tsx";
import { ClaudeIcon, CodexIcon, CursorIcon } from "#/components/ui/brand-icons.tsx";
import { CopyGlyph } from "#/components/ui/copy-button.tsx";
import { FadeInBlur } from "#/components/ui/fade-in-blur.tsx";
import { RollingLabel, RollingText } from "#/components/ui/rolling-text.tsx";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const InstallPrompt = () => {
  const { copied, copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <FadeInBlur className="mt-8 flex flex-col items-center gap-2">
      <Button
        onClick={() => {
          copy(INSTALL_PROMPT);
        }}
        aria-label="Copy install prompt"
      >
        <RollingLabel label={copied ? "Paste in your agent" : "Install Prompt"} />
        <motion.span
          key={copied ? "check" : "copy"}
          data-icon="inline-end"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ damping: 20, stiffness: 400, type: "spring" }}
          className="flex items-center justify-center"
        >
          <CopyGlyph copied={copied} />
        </motion.span>
      </Button>
      <span className="text-muted-foreground flex items-center gap-2 text-xs">
        <span>Works with any agent</span>
        <span className="flex items-center gap-1.5">
          <ClaudeIcon className="size-3.5" />
          <CodexIcon className="size-3.5" />
          <CursorIcon className="size-3.5" />
        </span>
      </span>
    </FadeInBlur>
  );
};

const ROLL_PALETTE = [
  "hsl(12 90% 66%)",
  "hsl(31 95% 62%)",
  "hsl(50 94% 57%)",
  "hsl(125 55% 60%)",
  "hsl(204 75% 60%)",
];

const OfferingsDeck = () => (
  <section className="relative flex flex-1 flex-col items-center justify-center overflow-x-clip sm:min-h-dvh sm:flex-none sm:gap-20 sm:[@media(max-height:44rem)]:gap-10 sm:[@media(max-height:44rem)]:pt-rail sm:[@media(max-height:44rem)]:pb-6">
    <header className="shrink-0 px-6 pt-4 text-center sm:pt-0 md:px-rail-text">
      <FadeInBlur>
        <HeroTitle>
          A game studio
          <br />
          <span className="text-muted-foreground">
            for your{" "}
            <RollingText words={["claude", "codex", "cursor", "agent"]} palette={ROLL_PALETTE} />
          </span>
        </HeroTitle>
      </FadeInBlur>
      <InstallPrompt />
    </header>

    <OfferingsHand />
    <div className="mx-auto mt-4 flex w-full max-w-sm flex-1 flex-col px-4 @container sm:hidden">
      <OfferingsPile />
    </div>
  </section>
);

const BuildPage = () => (
  <main className="flex min-h-svh flex-col pt-rail pb-rail sm:block sm:py-0">
    <OfferingsDeck />
  </main>
);

export const Route = createFileRoute("/_site/build")({
  component: BuildPage,
  head: () => docHead(buildDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(buildDoc) } },
});
