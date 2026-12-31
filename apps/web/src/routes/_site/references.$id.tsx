import { useRef } from "react";
import type { ReferenceDetail } from "@repo/contract/references/references-schema";
import { referencesGetInput } from "@repo/contract/references/references-schema";
import { appRouter } from "@repo/service";
import { Button } from "@repo/ui/components/button";
import { call, ORPCError } from "@orpc/server";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { CheckIcon, CopyIcon } from "lucide-react";

import { createRpcContext } from "#/auth/server.ts";
import { Blocks, SectionHeading } from "#/components/site/prose.tsx";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

type Clip = Extract<ReferenceDetail, { kind: "clip" }>;

type Effect = Extract<ReferenceDetail, { kind: "effect" }>;

type Model = Extract<ReferenceDetail, { kind: "model" }>;

const promptFor = ({ id, kind, name }: ReferenceDetail) =>
  ({
    clip: `Study the Vibedgames clip "${name}" and give my game the same feel. Open it with \`vg references get ${id}\` (or the references_get tool) and read the timing off its frames.`,
    effect: `Add the Vibedgames effect "${name}" to my game. Get it with \`vg references get ${id}\` (or the references_get tool), then fit its colour, size and timing to the game.`,
    model: `Use the Vibedgames model "${name}" in my game. Get it with \`vg references get ${id}\` (or the references_get tool), then play its animations by name and colour it to fit the game.`,
  })[kind];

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

const List = ({ heading, items }: { heading: string; items: string[] }) =>
  items.length > 0 && (
    <section className="space-y-3">
      <SectionHeading heading={heading} />
      <Blocks blocks={[{ items, kind: "ul" }]} />
    </section>
  );

const Layout = ({
  children,
  reference,
  sheet,
  source,
}: {
  children: React.ReactNode;
  reference: ReferenceDetail;
  sheet: string;
  source: string;
}) => {
  const { description, name, timings, video_url: video } = reference;
  const player = useRef<HTMLVideoElement>(null);

  return (
    <>
      <header className="space-y-4">
        <h1 className="text-3xl font-medium leading-[0.9] -tracking-[0.03em] sm:text-5xl">
          {name}
        </h1>
        <p className="text-muted-foreground leading-relaxed">{description}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <CopyPrompt prompt={promptFor(reference)} />
          <span className="text-muted-foreground text-xs">{source}</span>
        </div>
      </header>
      <video
        ref={player}
        src={video}
        aria-label={name}
        controls
        loop
        muted
        playsInline
        preload="metadata"
        className="aspect-video w-full rounded-2xl bg-black"
      />
      {timings.length > 0 && (
        <section className="space-y-3">
          <SectionHeading heading="When it happens" />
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
      <img src={sheet} alt={`Frames of ${name}, labelled in milliseconds`} className="w-full" />
      {children}
    </>
  );
};

const Credit = ({ credit }: Pick<Effect, "credit">) =>
  credit !== null && (
    <p className="text-muted-foreground">
      {"Adapted from "}
      <a
        href={credit.url}
        rel="noopener noreferrer"
        className="text-foreground underline underline-offset-4"
      >
        {credit.name}
      </a>
      {` (${credit.license}).`}
    </p>
  );

const EffectPage = ({ effect }: { effect: Effect }) => (
  <Layout reference={effect} sheet={effect.image_url} source={ENGINE_NAMES[effect.engine]}>
    <List
      heading="Controls"
      items={effect.controls.map(
        ({ default: value, name, what }) => `\`${name}\` (${value}): ${what}`,
      )}
    />
    <List heading="Good to know" items={effect.notes} />
    <section className="space-y-3">
      <SectionHeading heading="Source" />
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
      <Credit credit={effect.credit} />
    </section>
  </Layout>
);

const BYTES_PER_MB = 1024 * 1024;

const ModelPage = ({ model }: { model: Model }) => (
  <Layout
    reference={model}
    sheet={model.image_url}
    source={`${model.triangles.toLocaleString("en-US")} triangles, ${(model.bytes / BYTES_PER_MB).toFixed(1)} MB`}
  >
    <List
      heading="Animations"
      items={model.animations.map(
        ({ duration_ms: duration, name }) => `\`${name}\` (${(duration / 1000).toFixed(1)} s)`,
      )}
    />
    <List heading="Good to know" items={model.notes} />
    <section className="space-y-3">
      <SectionHeading heading="Source" />
      <a href={model.model_url} download className="underline underline-offset-4">
        Download the GLB
      </a>
      <Credit credit={model.credit} />
    </section>
  </Layout>
);

const ClipPage = ({ clip }: { clip: Clip }) => (
  <Layout
    reference={clip}
    sheet={clip.moment.url}
    source={clip.game === null ? "Clip" : `Recorded in ${clip.game}`}
  >
    <List heading="What to take from it" items={clip.take} />
    <List
      heading="Effects that do this"
      items={clip.effects.map(({ id, name }) => `[${name}](/references/${id})`)}
    />
  </Layout>
);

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
        // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to answer 404
        throw notFound();
      }

      throw error;
    }
  });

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
      {reference.kind === "effect" && <EffectPage effect={reference} />}
      {reference.kind === "model" && <ModelPage model={reference} />}
      {reference.kind === "clip" && <ClipPage clip={reference} />}
    </main>
  );
};

export const Route = createFileRoute("/_site/references/$id")({
  component: ReferencePage,
  loader: async ({ params }) => await fetchReference({ data: { id: params.id } }),
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.name} — Vibedgames` },
          { content: loaderData.description, name: "description" },
        ]
      : [],
  }),
});
