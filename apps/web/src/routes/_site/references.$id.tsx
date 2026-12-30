import { useRef } from "react";
import type { ReferenceDetail } from "@repo/contract/references/references-schema";
import { referencesGetInput } from "@repo/contract/references/references-schema";
import { appRouter } from "@repo/service";
import { Button } from "@repo/ui/components/button";
import { call, ORPCError } from "@orpc/server";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { CheckIcon, CopyIcon } from "lucide-react";

import { createRpcContext } from "#/auth/server.ts";
import { Text } from "#/components/site/prose.tsx";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { useORPC } from "#/lib/orpc.tsx";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const MAX_LISTED = 50;

type Clip = Extract<ReferenceDetail, { type: "clip" }>;

type Effect = Extract<ReferenceDetail, { type: "effect" }>;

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
    video={effect.video_url}
    sheet={effect.image_url}
    timings={effect.timings}
  >
    <List
      heading="Controls"
      items={effect.controls.map(
        ({ default: value, name, what }) => `\`${name}\` (${value}): ${what}`,
      )}
    />
    <List heading="Good to know" items={effect.notes} />
    <section className="space-y-3">
      <h2 className="text-lg font-medium -tracking-[0.02em]">Source</h2>
      {effect.files.map(({ content, path }) => (
        <details key={path}>
          <summary className="text-muted-foreground hover:text-foreground cursor-pointer font-mono text-xs transition-colors">
            {path}
          </summary>
          <pre className="mt-3 max-h-128 overflow-auto rounded-xl bg-black/40 p-4 font-mono text-xs leading-relaxed">
            {content}
          </pre>
        </details>
      ))}
      {effect.credit !== null && (
        <p className="text-muted-foreground">
          {"Adapted from "}
          <a
            href={effect.credit.url}
            rel="noopener noreferrer"
            className="text-foreground underline underline-offset-4"
          >
            {effect.credit.name}
          </a>
          {` (${effect.credit.license}).`}
        </p>
      )}
    </section>
  </Layout>
);

const ClipPage = ({ clip }: { clip: Clip }) => {
  const orpc = useORPC();

  const effects = useQuery(
    orpc.references.search.queryOptions({
      enabled: clip.effects.length > 0,
      input: { limit: MAX_LISTED, type: "effect" },
    }),
  );

  return (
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
        items={(effects.data?.references ?? [])
          .filter(({ id }) => clip.effects.includes(id))
          .map(({ id, title }) => `[${title}](/references/${id})`)}
      />
    </Layout>
  );
};

const fetchReference = createServerFn({ method: "GET" })
  .validator(referencesGetInput)
  .handler(async ({ data }) => {
    try {
      const reference: ReferenceDetail = await call(appRouter.references.get, data, {
        context: await createRpcContext(new Headers(getRequestHeaders())),
      });

      return reference;
    } catch (error) {
      if (error instanceof ORPCError && error.code === "NOT_FOUND") {
        return null;
      }

      throw error;
    }
  });

const loadReference = async (id: string) => {
  const reference = await fetchReference({ data: { id } });

  if (reference === null) {
    // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to answer 404
    throw notFound();
  }

  return reference;
};

const ReferencePage = () => {
  const reference = Route.useLoaderData();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-10 px-6 pt-28 pb-16 text-sm select-text md:px-rail-text">
      <Link
        to="/references"
        className="text-muted-foreground hover:text-foreground -mb-4 text-xs transition-colors"
      >
        All references
      </Link>
      {reference.type === "effect" ? (
        <EffectPage effect={reference} />
      ) : (
        <ClipPage clip={reference} />
      )}
    </main>
  );
};

export const Route = createFileRoute("/_site/references/$id")({
  component: ReferencePage,
  loader: async ({ params }) => await loadReference(params.id),
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.title} — Vibedgames` },
          { content: loaderData.summary, name: "description" },
        ]
      : [],
  }),
});
