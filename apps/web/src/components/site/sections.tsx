import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
} from "lucide-react";

import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "cn";

import type { FeaturedGame } from "#/components/game/data.ts";
import { featuredGames, gameUrl } from "#/components/game/data.ts";
import { SiteLinks, Text } from "#/components/site/prose.tsx";
import type { Landing, PromptCard, SetupOption } from "#/lib/landing.ts";
import { headingId } from "#/lib/doc.ts";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const CARD = "rounded-2xl bg-card shadow-surface";

export const PILL_PRIMARY = buttonVariants({ size: "lg" });

export const PILL_SECONDARY = buttonVariants({ size: "lg", variant: "secondary" });

const CopyGlyph = ({ copied, className }: { copied: boolean; className?: string }) =>
  copied ? <CheckIcon className={className} /> : <CopyIcon className={className} />;

/** A pill that copies `text`, and says so for two seconds. */
export const CopyPill = ({
  text,
  label,
  copiedLabel,
  toast,
  className,
}: {
  text: string;
  label: string;
  copiedLabel: string;
  toast: string;
  className?: string;
}) => {
  const { copied, copy } = useCopyToClipboard({ successToast: toast });

  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        copy(text);
      }}
    >
      {copied === null ? label : copiedLabel}
      <CopyGlyph copied={copied !== null} />
    </button>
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
      "mr-[0.06em] ml-[0.2em] inline-flex h-[0.86em] min-w-[0.86em] -translate-y-[0.06em] items-center justify-center gap-[0.12em] rounded-[0.22em] px-[0.14em] align-middle shadow-chip [&_svg]:size-[0.5em]",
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
    <h1 className="text-hero leading-[1.05] font-medium -tracking-[0.035em] text-balance sm:text-hero-lg">
      {title}
    </h1>
    <p className="text-muted-foreground mt-6 max-w-xl text-lead leading-relaxed text-pretty">
      <Text text={lead} />
    </p>
    <div className="mt-10 flex flex-wrap items-center justify-center gap-2">{actions}</div>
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
    <figure className="relative mt-20 overflow-hidden rounded-2xl sm:mt-24 sm:rounded-3xl">
      <img
        src="/og.jpg"
        alt=""
        className="absolute inset-0 size-full scale-110 object-cover blur-2xs brightness-90"
      />
      <div className="relative px-3 py-8 sm:px-12 sm:py-16">
        <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl bg-card/95 shadow-surface backdrop-blur">
          <div className="flex items-center gap-1.5 border-b border-white/5 px-4 py-3">
            <span className="size-2.5 rounded-full bg-window-close" />
            <span className="size-2.5 rounded-full bg-window-minimize" />
            <span className="size-2.5 rounded-full bg-window-zoom" />
          </div>
          <div className="space-y-4 px-4 pt-5 pb-4 sm:px-8 sm:pt-8">
            <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-white/10 px-3.5 py-2 text-xs sm:text-sm">
              {ask}
            </p>
            <p className="text-muted-foreground font-mono text-2xs">{used}</p>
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

const SectionTitle = ({ heading, id }: { heading: string; id: string }) => (
  <h2
    id={id}
    className="scroll-mt-24 text-section leading-[1.08] font-medium -tracking-[0.03em] whitespace-pre-line sm:text-section-lg"
  >
    {heading}
  </h2>
);

const Section = ({
  heading,
  docHeading,
  children,
}: {
  heading: string;
  docHeading: string;
  children: React.ReactNode;
}) => (
  <section className="mt-28 sm:mt-36" aria-labelledby={headingId(docHeading)}>
    <SectionTitle heading={heading} id={headingId(docHeading)} />
    <div className="mt-10">{children}</div>
  </section>
);

const ToolChips = ({ tools }: { tools: readonly string[] }) => (
  <ul className="mt-auto flex flex-wrap gap-1.5 pt-5">
    {tools.map((tool) => (
      <li
        key={tool}
        className="text-foreground/80 rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-2xs leading-5"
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
      className={
        features.cards.length === 4
          ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          : "gap-3 sm:columns-2 lg:columns-3"
      }
    >
      {features.cards.map((card) => (
        <li
          key={card.title}
          className={cn(CARD, "mb-3 flex break-inside-avoid flex-col p-6 last:mb-0 sm:last:mb-3")}
        >
          <h3 className="text-sm font-medium">{card.title}</h3>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            <Text text={card.text} />
          </p>
          {card.tools && <ToolChips tools={card.tools} />}
        </li>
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
        <li key={card.title} className={cn(CARD, "p-6")}>
          <h3 className="text-sm font-medium">{card.title}</h3>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            <Text text={card.text} />
          </p>
        </li>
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
      <pre className="flex-1 p-5 font-mono text-(length:--text-ui) leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        <code>{code.text}</code>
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
            <button
              key={o.id}
              type="button"
              role="tab"
              aria-selected={o.id === option.id}
              onClick={() => {
                setSelected(o.id);
              }}
              className={cn(
                "h-8 rounded-full px-3.5 text-(length:--text-ui) font-medium shadow-rim transition-[background-color,color] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                o.id === option.id
                  ? "bg-secondary-active text-foreground"
                  : "text-foreground/80 bg-card hover:bg-popover",
              )}
            >
              {o.name}
            </button>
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
  <section
    className="mt-28 grid gap-10 sm:mt-36 lg:grid-cols-2"
    aria-labelledby={headingId(faq.docHeading)}
  >
    <div>
      <SectionTitle heading={faq.heading} id={headingId(faq.docHeading)} />
      <p className="text-muted-foreground mt-6 text-sm">Something else? We read every message.</p>
      <a href="/contact" className={cn(PILL_SECONDARY, "mt-6")}>
        Contact us
      </a>
    </div>
    <div className="border-t border-border">
      {faq.items.map((item, i) => (
        <details key={item.question} open={i === 0} className="group border-b border-border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lead outline-none focus-visible:underline [&::-webkit-details-marker]:hidden">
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
  <main className="mx-auto flex min-h-dvh w-full max-w-272 select-text flex-col px-5 pt-28 pb-16 md:px-rail-text">
    {hero}
    {showcase}
    <Features features={landing.features} />
    <Prompts prompts={landing.prompts} />
    <Trust trust={landing.trust} />
    <Setup setup={landing.setup} actions={setupActions} />
    <Faq faq={landing.faq} />
    <footer className="text-muted-foreground mt-32 flex flex-wrap gap-x-4 gap-y-2 border-t border-dashed pt-6 font-mono text-xs">
      <SiteLinks current={landing.path} />
    </footer>
  </main>
);
