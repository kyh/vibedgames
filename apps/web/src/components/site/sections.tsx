import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import type { LucideProps } from "lucide-react";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
} from "lucide-react";

import { Button } from "@repo/ui/components/button";
import { cn } from "cn";

import type { FeaturedGame } from "#/components/game/data.ts";
import { featuredGames, gameUrl } from "#/components/game/data.ts";
import { CARD, CardTile, Text } from "#/components/site/prose.tsx";
import { SectionAction } from "#/components/site/section-action.tsx";
import { SectionTitle, SitePage } from "#/components/site/site-page.tsx";
import type { Landing, PromptCard, SetupOption } from "#/lib/landing.ts";
import { headingId } from "#/lib/doc.ts";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const CopyGlyph = ({ copied, ...props }: { copied: boolean } & LucideProps) =>
  copied ? <CheckIcon {...props} /> : <CopyIcon {...props} />;

/** A button that copies `text`, and says so for two seconds. */
export const CopyButton = ({
  text,
  label,
  copiedLabel,
  toast,
}: {
  text: string;
  label: string;
  copiedLabel: string;
  toast: string;
}) => {
  const { copied, copy } = useCopyToClipboard({ successToast: toast });

  return (
    <Button
      onClick={() => {
        copy(text);
      }}
    >
      {copied === null ? label : copiedLabel}
      <CopyGlyph data-icon="inline-end" copied={copied !== null} />
    </Button>
  );
};

const CHIP_TONES = {
  default: "bg-foreground text-background",
  quiet: "bg-secondary px-[0.18em] text-foreground",
  terminal: "bg-terminal text-white",
};

/** A small rounded tile set into a headline, the way a logo sits in a sentence. */
export const TitleChip = ({
  children,
  tone = "default",
}: {
  children: React.ReactNode;
  tone?: keyof typeof CHIP_TONES;
}) => (
  <span
    aria-hidden
    className={cn(
      "mr-[0.06em] ml-[0.2em] inline-flex h-[0.86em] min-w-[0.86em] -translate-y-[0.06em] items-center justify-center gap-[0.12em] rounded-[0.22em] px-[0.14em] align-middle shadow-rim [&_svg]:size-[0.5em]",
      CHIP_TONES[tone],
    )}
  >
    {children}
  </span>
);

export const Hero = ({
  title,
  lead,
  actions,
}: {
  title: React.ReactNode;
  lead: string;
  actions: React.ReactNode;
}) => (
  <header className="flex flex-col items-center text-center">
    <h1 className="type-display text-4xl/[1.05] text-balance sm:text-5xl/[1.05]">{title}</h1>
    <p className="text-muted-foreground mt-5 max-w-xl text-base/6 text-pretty">
      <Text text={lead} />
    </p>
    <div className="mt-8 flex flex-wrap items-center justify-center gap-2">{actions}</div>
  </header>
);

const SHOWCASE_SLUGS = new Set([
  "showdown",
  "kapow",
  "strikeforce",
  "moba",
  "battle-arena",
  "crazy-waymo",
]);

const SHOWCASE_GAMES = featuredGames.filter((game) => SHOWCASE_SLUGS.has(game.slug));

const CYCLE_MS = 6000;

const GalleryTile = ({
  game,
  active,
  playing,
}: {
  game: FeaturedGame;
  active: boolean;
  playing: boolean;
}) => (
  <a
    href={gameUrl(game.slug)}
    rel="noopener noreferrer"
    tabIndex={-1}
    className={cn(
      "relative block overflow-hidden rounded-lg bg-black transition-[box-shadow,opacity] duration-300",
      active ? "ring-2 ring-white/80" : "opacity-70 hover:opacity-100",
    )}
  >
    <img src={game.preview} alt="" loading="lazy" className="aspect-video w-full object-cover" />
    {active && game.clip !== undefined && (
      <video
        key={`${game.slug}-${playing}`}
        src={game.clip}
        poster={game.preview}
        autoPlay={playing}
        muted
        loop
        playsInline
        className="absolute inset-0 size-full object-cover"
      />
    )}
    <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-2.5 pt-6 pb-2 text-left text-2xs font-medium text-white">
      {game.name}
    </span>
  </a>
);

/**
 * The painted backdrop with an agent's window on it: someone asks to see the
 * games, the gallery `games_browse` draws answers, and the tiles take turns
 * playing their clips.
 */
export const Showcase = ({ ask, used }: { ask: string; used: string }) => {
  const reduceMotion = useReducedMotion() ?? false;
  const [index, setIndex] = useState(0);
  const [advancing, setAdvancing] = useState(true);
  const [paused, setPaused] = useState(false);
  const playing = !paused && !reduceMotion;
  const count = SHOWCASE_GAMES.length;
  const game = SHOWCASE_GAMES[index];

  useEffect(() => {
    const timer =
      !playing || !advancing
        ? undefined
        : setInterval(() => {
            setIndex((i) => (i + 1) % count);
          }, CYCLE_MS);

    return () => {
      clearInterval(timer);
    };
  }, [playing, advancing, count]);

  const step = (by: number) => {
    setAdvancing(false);
    setIndex((i) => (i + by + count) % count);
  };

  return (
    <figure className="relative mt-20 overflow-hidden rounded-2xl sm:mt-24">
      <img
        src="/og.jpg"
        alt=""
        className="absolute inset-0 size-full scale-110 object-cover blur-2xs brightness-90"
      />
      <div className="relative px-3 py-8 sm:px-12 sm:py-16">
        <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl bg-card shadow-surface">
          <div className="flex items-center gap-1.5 border-b border-white/5 px-4 py-3">
            <span className="size-2.5 rounded-full bg-window-close" />
            <span className="size-2.5 rounded-full bg-window-minimize" />
            <span className="size-2.5 rounded-full bg-window-zoom" />
          </div>
          <div className="space-y-4 px-4 pt-5 pb-4 sm:px-8 sm:pt-8">
            <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-white/10 px-3.5 py-2 text-xs sm:text-sm">
              {ask}
            </p>
            <p className="text-muted-foreground font-code text-2xs">{used}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
              {SHOWCASE_GAMES.map((g, i) => (
                <GalleryTile key={g.slug} game={g} active={i === index} playing={playing} />
              ))}
            </div>
          </div>
          <figcaption className="text-muted-foreground flex items-center justify-between gap-3 border-t border-white/5 px-4 py-2.5 text-2xs">
            <span className="min-w-0 truncate">
              Made with Vibedgames: <span className="text-foreground">{game?.name ?? ""}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {!reduceMotion && (
                <button
                  type="button"
                  aria-label={paused ? "Play clips" : "Pause clips"}
                  onClick={() => {
                    setPaused(!paused);
                    setAdvancing(paused);
                  }}
                  className="hover:text-foreground rounded p-1 transition-colors"
                >
                  {paused ? <PlayIcon className="size-3.5" /> : <PauseIcon className="size-3.5" />}
                </button>
              )}
              <button
                type="button"
                aria-label="Previous game"
                onClick={() => {
                  step(-1);
                }}
                className="hover:text-foreground rounded p-1 transition-colors"
              >
                <ChevronLeftIcon className="size-3.5" />
              </button>
              <span className="tabular-nums">
                {index + 1} of {count}
              </span>
              <button
                type="button"
                aria-label="Next game"
                onClick={() => {
                  step(1);
                }}
                className="hover:text-foreground rounded p-1 transition-colors"
              >
                <ChevronRightIcon className="size-3.5" />
              </button>
            </span>
            {game ? (
              <a
                href={gameUrl(game.slug)}
                rel="noopener noreferrer"
                className="hover:text-foreground hidden shrink-0 transition-colors sm:block"
              >
                Play {game.name} →
              </a>
            ) : null}
          </figcaption>
        </div>
      </div>
    </figure>
  );
};

const Section = ({
  heading,
  docHeading,
  children,
}: {
  heading: string;
  docHeading: string;
  children: React.ReactNode;
}) => (
  <section className="mt-28" aria-labelledby={headingId(docHeading)}>
    <SectionTitle name={docHeading}>{heading}</SectionTitle>
    <div className="mt-8">{children}</div>
  </section>
);

const ToolChips = ({ tools }: { tools: readonly string[] }) => (
  <ul className="mt-auto flex flex-wrap gap-1.5 pt-5">
    {tools.map((tool) => (
      <li
        key={tool}
        className="text-foreground/90 bg-secondary rounded-md px-1.5 py-0.5 font-code text-2xs/5"
      >
        {tool}
      </li>
    ))}
  </ul>
);

const Features = ({ features }: { features: Landing["features"] }) => (
  <Section heading={features.heading} docHeading={features.docHeading}>
    {features.intro !== undefined && (
      <p className="text-muted-foreground -mt-4 mb-8 max-w-2xl text-sm leading-relaxed">
        <Text text={features.intro} />
      </p>
    )}
    <ul
      className={cn(
        "grid gap-3 sm:grid-cols-2",
        features.cards.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
      )}
    >
      {features.cards.map((card) => (
        <CardTile key={card.title} card={card}>
          {card.tools && <ToolChips tools={card.tools} />}
        </CardTile>
      ))}
    </ul>
  </Section>
);

const PromptTile = ({ card }: { card: PromptCard }) => {
  const { copied, copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <button
      type="button"
      aria-label={`Copy prompt: ${card.prompt}`}
      onClick={() => {
        copy(card.prompt);
      }}
      className={cn(
        CARD,
        "group flex size-full cursor-pointer flex-col gap-4 p-6 text-left transition-colors outline-none hover:bg-foreground/2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      )}
    >
      <span className="text-muted-foreground flex w-full items-center justify-between text-sm">
        {card.label}
        <CopyGlyph
          copied={copied !== null}
          className="size-4 opacity-60 transition-opacity group-hover:opacity-100"
        />
      </span>
      <span className="text-sm leading-relaxed">{card.prompt}</span>
    </button>
  );
};

const Prompts = ({ prompts }: { prompts: Landing["prompts"] }) => (
  <Section heading={prompts.heading} docHeading={prompts.docHeading}>
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {prompts.cards.map((card) => (
        <li key={card.prompt}>
          <PromptTile card={card} />
        </li>
      ))}
    </ul>
  </Section>
);

const Trust = ({ trust }: { trust: Landing["trust"] }) => (
  <Section heading={trust.heading} docHeading={trust.docHeading}>
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {trust.cards.map((card) => (
        <CardTile key={card.title} card={card} />
      ))}
    </ul>
  </Section>
);

const CodePanel = ({ option }: { option: SetupOption }) => {
  const { copied, copy } = useCopyToClipboard({ successToast: "Copied." });

  const { code } = option;

  return (
    <div className={cn(CARD, "flex flex-col overflow-hidden lg:min-h-64")}>
      <div className="text-muted-foreground flex items-center justify-between border-b border-border px-5 py-3 text-sm">
        <span>{code.file}</span>
        <button
          type="button"
          onClick={() => {
            copy(code.text);
          }}
          className="hover:text-foreground text-foreground/90 flex items-center gap-1.5 transition-colors"
        >
          <CopyGlyph copied={copied !== null} className="size-3.5" />
          {copied === null ? "Copy" : "Copied"}
        </button>
      </div>
      <pre className="flex-1 p-5 font-code text-(length:--text-ui) leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        <code className="font-code">{code.text}</code>
      </pre>
      {option.action && (
        <div className="border-t border-border px-5 py-3">
          <a
            href={option.action.href}
            rel="noopener noreferrer"
            className="text-foreground text-sm underline underline-offset-4"
          >
            {option.action.label} →
          </a>
        </div>
      )}
    </div>
  );
};

const Setup = ({ setup, actions }: { setup: Landing["setup"]; actions?: React.ReactNode }) => {
  const [selected, setSelected] = useState(setup.options[0]?.id ?? "");
  const option = setup.options.find((o) => o.id === selected) ?? setup.options[0];

  if (!option) {
    return null;
  }

  return (
    <Section heading={setup.heading} docHeading={setup.docHeading}>
      {setup.options.length > 1 && (
        <div role="tablist" aria-label="Set up with" className="mb-4 flex flex-wrap gap-1.5">
          {setup.options.map((o) => (
            <Button
              key={o.id}
              role="tab"
              size="sm"
              variant={o.id === option.id ? "secondary" : "ghost"}
              aria-selected={o.id === option.id}
              onClick={() => {
                setSelected(o.id);
              }}
            >
              {o.name}
            </Button>
          ))}
        </div>
      )}
      <div role="tabpanel" className="grid gap-3 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
        <ol className="flex flex-col gap-3">
          {option.steps.map((step, i) => (
            <li key={step} className={cn(CARD, "flex gap-3.5 p-6")}>
              <span className="bg-secondary flex size-6 shrink-0 items-center justify-center rounded-full text-xs tabular-nums">
                {i + 1}
              </span>
              <p className="text-muted-foreground pt-0.5 text-sm leading-relaxed">
                <Text text={step} />
              </p>
            </li>
          ))}
          {option.note !== undefined && (
            <li className="text-muted-foreground px-1 text-xs leading-relaxed">
              <Text text={option.note} />
            </li>
          )}
        </ol>
        <CodePanel option={option} />
      </div>
      {actions === undefined ? null : <div className="mt-8 flex flex-wrap gap-2">{actions}</div>}
    </Section>
  );
};

const Faq = ({ faq }: { faq: Landing["faq"] }) => (
  <section className="mt-28 grid gap-10 lg:grid-cols-2" aria-labelledby={headingId(faq.docHeading)}>
    <div>
      <SectionTitle name={faq.docHeading}>{faq.heading}</SectionTitle>
      <p className="text-muted-foreground mt-4 mb-6 text-sm">
        Something else? We read every message.
      </p>
      <SectionAction action={{ href: "/contact", label: "Contact us" }} />
    </div>
    <div className="border-t border-border">
      {faq.items.map((item, i) => (
        <details key={item.question} open={i === 0} className="group border-b border-border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-base outline-none focus-visible:underline [&::-webkit-details-marker]:hidden">
            {item.question}
            <PlusIcon className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-45" />
          </summary>
          <div className="text-muted-foreground space-y-3 pb-6 text-sm leading-relaxed">
            {item.answer.map((text) => (
              <p key={text}>
                <Text text={text} />
              </p>
            ))}
          </div>
        </details>
      ))}
    </div>
  </section>
);

/**
 * A landing page in the layout of an MCP product page: a centred hero, a
 * showcase, then cards, prompts, setup and questions. Every word comes from
 * `landing`, which also writes the page's markdown, so the two never disagree.
 */
export const LandingPage = ({
  landing,
  hero,
  showcase,
  setupActions,
}: {
  landing: Landing;
  hero: React.ReactNode;
  showcase: React.ReactNode;
  setupActions?: React.ReactNode;
}) => (
  <SitePage current={landing.path}>
    <main>
      {hero}
      {showcase}
      <Features features={landing.features} />
      <Prompts prompts={landing.prompts} />
      <Trust trust={landing.trust} />
      <Setup setup={landing.setup} actions={setupActions} />
      <Faq faq={landing.faq} />
    </main>
  </SitePage>
);
