import { useRef } from "react";
import type { ReferenceDetail } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckIcon, CopyIcon } from "lucide-react";

import { Text } from "#/components/site/prose.tsx";
import { effectList } from "#/lib/effect-list.ts";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { siteConfig } from "#/lib/site-config.ts";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

type Clip = Extract<ReferenceDetail, { type: "clip" }>;

type Effect = (typeof effectList)[number];

interface Timing {
  at_ms: number;
  what: string;
}

const promptFor = (reference: { id: string; title: string }, type: ReferenceDetail["type"]) =>
  type === "effect"
    ? `Add the Vibedgames effect "${reference.title}" to my game. Get it with \`vg references get ${reference.id}\` (or the references_get tool), then fit its colour, size and timing to the game.`
    : `Study the Vibedgames clip "${reference.title}" and give my game the same feel. Open it with \`vg references get ${reference.id}\` (or the references_get tool) and read the timing off its frames.`;

const CopyPrompt = ({ prompt }: { prompt: string }) => {
  const { copied, copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <Button
      onClick={() => {
        copy(prompt);
      }}
    >
      {copied === null ? <CopyIcon /> : <CheckIcon />}
      Copy prompt
    </Button>
  );
};

const List = ({ heading, items }: { heading: string; items: readonly string[] }) =>
  items.length > 0 && (
    <section className="space-y-3">
      <h2 className="text-lg font-medium -tracking-[0.02em]">{heading}</h2>
      <ul className="text-muted-foreground list-disc space-y-2 pl-5 leading-relaxed">
        {items.map((item) => (
          <li key={item}>
            <Text text={item} />
          </li>
        ))}
      </ul>
    </section>
  );

const Layout = ({
  children,
  prompt,
  sheet,
  source,
  summary,
  timings,
  title,
  video,
}: {
  children: React.ReactNode;
  prompt: string;
  sheet: string;
  source: string;
  summary: string;
  timings: readonly Timing[];
  title: string;
  video: string;
}) => {
  const player = useRef<HTMLVideoElement>(null);

  return (
    <>
      <header className="space-y-4">
        <h1 className="text-3xl font-medium leading-[0.9] -tracking-[0.03em] sm:text-5xl">
          {title}
        </h1>
        <p className="text-muted-foreground leading-relaxed">{summary}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <CopyPrompt prompt={prompt} />
          <span className="text-muted-foreground text-xs">{source}</span>
        </div>
      </header>
      <video
        ref={player}
        src={video}
        aria-label={title}
        controls
        loop
        muted
        playsInline
        preload="metadata"
        className="aspect-video w-full rounded-2xl bg-black"
      />
      {timings.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium -tracking-[0.02em]">When it happens</h2>
          <ol>
            {timings.map(({ at_ms: at, what }) => (
              <li key={`${at}-${what}`}>
                <Button
                  variant="link-muted"
                  size="title"
                  className="-mx-2 w-full justify-start gap-4"
                  onClick={() => {
                    if (player.current) {
                      player.current.pause();
                      player.current.currentTime = at / 1000;
                    }
                  }}
                >
                  <span className="w-16 shrink-0 text-left font-mono text-xs tabular-nums">
                    {at} ms
                  </span>
                  <span className="text-left whitespace-normal">{what}</span>
                </Button>
              </li>
            ))}
          </ol>
        </section>
      )}
      <img src={sheet} alt={`Frames of ${title}, labelled in milliseconds`} className="w-full" />
      {children}
    </>
  );
};

const EffectPage = ({ effect }: { effect: Effect }) => (
  <Layout
    title={effect.title}
    summary={effect.summary}
    source={ENGINE_NAMES[effect.engine]}
    prompt={promptFor(effect, "effect")}
    video={effect.videoPath}
    sheet={effect.imagePath}
    timings={effect.timings}
  >
    <List
      heading="Controls"
      items={effect.controls.map(
        ({ default: value, name, what }) => `\`${name}\` (${value}): ${what}`,
      )}
    />
    <List heading="Good to know" items={effect.notes} />
    <p className="text-muted-foreground">
      <a
        href={`${siteConfig.repository}/blob/main/references/effects/${effect.id}/${effect.id}.ts`}
        rel="noopener noreferrer"
        className="text-foreground underline underline-offset-4"
      >
        Read the source
      </a>
      {effect.credit !== null && (
        <>
          {". Adapted from "}
          <a
            href={effect.credit.url}
            rel="noopener noreferrer"
            className="text-foreground underline underline-offset-4"
          >
            {effect.credit.name}
          </a>
          {` (${effect.credit.license}).`}
        </>
      )}
    </p>
  </Layout>
);

const ClipPage = ({ clip }: { clip: Clip }) => (
  <Layout
    title={clip.title}
    summary={clip.summary}
    source={clip.game === null ? "Clip" : `Recorded in ${clip.game}`}
    prompt={promptFor(clip, "clip")}
    video={clip.video_url}
    sheet={clip.moment.url}
    timings={clip.timings}
  >
    <List heading="What to take from it" items={clip.take} />
    <List
      heading="Effects that do this"
      items={effectList
        .filter(({ id }) => clip.effects.includes(id))
        .map(({ id, title }) => `[${title}](/references/${id})`)}
    />
  </Layout>
);

const ClipLoader = ({ id }: { id: string }) => {
  const orpc = useORPC();
  const { data, isError } = useQuery(orpc.references.get.queryOptions({ input: { id } }));

  if (isError) {
    return <p className="text-muted-foreground">There is no reference here any more.</p>;
  }

  return data?.type === "clip" ? (
    <ClipPage clip={data} />
  ) : (
    <>
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="aspect-video w-full rounded-2xl" />
    </>
  );
};

const ReferencePage = () => {
  const { id } = Route.useParams();
  const effect = effectList.find((candidate) => candidate.id === id);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-10 px-6 pt-28 pb-16 text-sm select-text md:px-rail-text">
      <Link
        to="/references"
        className="text-muted-foreground hover:text-foreground -mb-4 text-xs transition-colors"
      >
        All references
      </Link>
      {effect ? <EffectPage effect={effect} /> : <ClipLoader id={id} />}
    </main>
  );
};

export const Route = createFileRoute("/_site/references/$id")({
  component: ReferencePage,
  head: ({ params }) => {
    const effect = effectList.find(({ id }) => id === params.id);

    return {
      meta: [
        { title: `${effect?.title ?? "Reference clip"} — Vibedgames` },
        ...(effect ? [{ content: effect.summary, name: "description" }] : []),
      ],
    };
  },
});
