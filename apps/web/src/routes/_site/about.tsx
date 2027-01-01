import { createFileRoute } from "@tanstack/react-router";

import { AgentIcon } from "#/components/site/agent-icon.tsx";
import { CartridgeWall } from "#/components/site/cartridge-wall.tsx";
import { PointScene } from "#/components/site/point-scene.tsx";
import { CARD, Text } from "#/components/site/prose.tsx";
import { SectionAction } from "#/components/site/section-action.tsx";
import { CopyButton } from "#/components/site/sections.tsx";
import { CardGrid, Hero, SitePage } from "#/components/site/site-page.tsx";
import { aboutDoc } from "#/content/about.ts";
import { bundle, platformPoints } from "#/content/platform-points.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { PASTE_IN_AGENT_TOAST } from "#/lib/use-copy-to-clipboard.ts";
import { cn } from "cn";

const InstallButton = () => (
  <CopyButton
    text={INSTALL_PROMPT}
    label="Copy install prompt"
    copiedLabel="Paste it in your agent"
    toast={PASTE_IN_AGENT_TOAST}
  />
);

const Points = () => (
  <div className="mt-20">
    <CardGrid columns={3}>
      {platformPoints.items.map((point) => (
        <li key={point.title} className={cn(CARD, "overflow-hidden")}>
          <PointScene scene={point.scene} />
          <div className="p-6">
            <h2 className="text-base font-medium">{point.title}</h2>
            <p className="text-muted-foreground mt-1 text-sm/5.5 text-pretty">
              <Text text={point.text} />
            </p>
          </div>
        </li>
      ))}
    </CardGrid>
  </div>
);

const Bundle = () => (
  <section className={cn(CARD, "relative mt-3 overflow-hidden")}>
    <CartridgeWall className="h-56 sm:absolute sm:inset-y-0 sm:right-0 sm:h-auto sm:w-3/5" />
    <div className="relative p-6 sm:flex sm:min-h-88 sm:max-w-100 sm:flex-col sm:justify-between sm:p-10">
      <div>
        <h2 className="type-display text-3xl/[1.15] text-balance">{bundle.heading}</h2>
        <p className="text-muted-foreground mt-3 text-base/6 text-pretty">{bundle.text}</p>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <InstallButton />
        <SectionAction action={{ href: "/discover", label: "Browse games" }} />
      </div>
    </div>
  </section>
);

const AboutPage = () => (
  <SitePage current={aboutDoc.path}>
    <main>
      <Hero
        title={
          <>
            To build AAA games, your{" "}
            <span className="whitespace-nowrap">
              <AgentIcon />
              agent
            </span>{" "}
            needs three things.
          </>
        }
        lead="Vibedgames bundles all three."
      />
      <Points />
      <Bundle />
    </main>
  </SitePage>
);

export const Route = createFileRoute("/_site/about")({
  component: AboutPage,
  head: () => docHead(aboutDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(aboutDoc) } },
});
