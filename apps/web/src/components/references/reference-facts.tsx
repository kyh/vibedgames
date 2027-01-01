import type { ReferenceDetail } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";

import { Blocks, Text } from "#/components/site/prose.tsx";
import { ENGINE_NAMES } from "#/lib/engine-names.ts";
import { siteConfig } from "#/lib/site-config.ts";

type Capture = Extract<ReferenceDetail, { kind: "capture" }>;

type Prefab = Extract<ReferenceDetail, { kind: "prefab" }>;

type Model = Extract<ReferenceDetail, { kind: "model" }>;

const BYTES_PER_MB = 1024 * 1024;

const LINK_CLASS = "text-foreground underline underline-offset-4";

const Section = ({ children, heading }: { children: React.ReactNode; heading: string }) => (
  <section className="space-y-3">
    <h2 className="text-(length:--text-ui) font-medium">{heading}</h2>
    {children}
  </section>
);

const List = ({ heading, items }: { heading: string; items: string[] }) =>
  items.length > 0 && (
    <Section heading={heading}>
      <Blocks blocks={[{ items, kind: "ul" }]} />
    </Section>
  );

const Rows = ({ rows }: { rows: { label: string; value: React.ReactNode }[] }) => (
  <dl className="text-(length:--text-ui)">
    {rows.map(({ label, value }) => (
      <div key={label} className="flex justify-between gap-4 border-b py-2 last:border-0">
        <dt className="text-muted-foreground shrink-0">{label}</dt>
        <dd className="min-w-0 text-right">{value}</dd>
      </div>
    ))}
  </dl>
);

const Frames = ({ name, sheet }: { name: string; sheet: string }) => (
  <Section heading="Frames">
    <a
      href={sheet}
      target="_blank"
      rel="noreferrer"
      className="focus-visible:outline-ring block overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <img src={sheet} alt={`Frames of ${name}, labelled in milliseconds`} className="w-full" />
    </a>
  </Section>
);

const Timings = ({
  onSeek,
  timings,
}: {
  onSeek: (seconds: number) => void;
  timings: ReferenceDetail["timings"];
}) =>
  timings.length > 0 && (
    <Section heading="When it happens">
      <ol className="space-y-3">
        {timings.map(({ at_ms: at, what }) => (
          <li key={`${at}-${what}`}>
            <Button
              variant="link"
              size="inline"
              className="w-full items-baseline justify-start gap-3"
              onClick={() => {
                onSeek(at / 1000);
              }}
            >
              <span className="text-muted-foreground w-14 shrink-0 text-left font-mono text-xs tabular-nums">
                {at} ms
              </span>
              <span className="text-muted-foreground group-hover/button:text-foreground text-left font-normal whitespace-normal">
                <Text text={what} />
              </span>
            </Button>
          </li>
        ))}
      </ol>
    </Section>
  );

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

const count = (value: number) => value.toLocaleString("en-US");

const creditRows = (label: string, credit: Capture["credit"]) =>
  credit === null
    ? [{ label: "Creator", value: siteConfig.name }]
    : [
        {
          label,
          value: (
            <>
              <a href={credit.url} rel="noopener noreferrer" className={LINK_CLASS}>
                {credit.name}
              </a>
              {credit.license !== undefined && ` (${credit.license})`}
            </>
          ),
        },
      ];

const prefabRows = ({ cost, credit, duration_ms: length, engine }: Prefab) => [
  { label: "Made for", value: ENGINE_NAMES[engine] },
  { label: "Length", value: length === null ? "Until stopped" : seconds(length) },
  { label: "Draw calls", value: count(cost.draw_calls) },
  { label: "Particles", value: count(cost.particles) },
  ...creditRows("Adapted from", credit),
];

const modelRows = ({ bytes, credit, model_url: url, triangles }: Model) => [
  { label: "Triangles", value: count(triangles) },
  {
    label: "File",
    value: (
      <a href={url} download className={LINK_CLASS}>
        {`GLB, ${(bytes / BYTES_PER_MB).toFixed(1)} MB`}
      </a>
    ),
  },
  ...creditRows("Made by", credit),
];

const recordingRows = (recording: Capture["recording"]) =>
  recording === null
    ? []
    : [
        { label: "Length", value: seconds(recording.duration_ms) },
        { label: "Frame rate", value: `${Math.round(recording.fps)} fps` },
      ];

const captureRows = ({ credit, game, recording }: Capture) => [
  ...(game === null ? [] : [{ label: "Captured in", value: game }]),
  ...recordingRows(recording),
  ...(credit === null ? [] : creditRows("Made by", credit)),
];

const PrefabFacts = ({ prefab }: { prefab: Prefab }) => (
  <>
    <List
      heading="Controls"
      items={prefab.controls.map(
        ({ default: value, name, what }) => `\`${name}\` (${value}): ${what}`,
      )}
    />
    <List heading="Good to know" items={prefab.notes} />
    <Frames name={prefab.name} sheet={prefab.image_url} />
    <Section heading="Source">
      {prefab.files.map(({ content, path }) => (
        <details key={path}>
          <summary className="text-muted-foreground hover:text-foreground cursor-pointer font-mono text-xs transition-colors">
            {path}
          </summary>
          <pre className="bg-card shadow-rim mt-3 max-h-128 overflow-auto rounded-lg p-3 font-mono text-xs leading-relaxed">
            {content}
          </pre>
        </details>
      ))}
    </Section>
  </>
);

const ModelFacts = ({ model }: { model: Model }) => (
  <>
    <List
      heading="Animations"
      items={model.animations.map(
        ({ duration_ms: length, name }) => `\`${name}\`: ${seconds(length)}`,
      )}
    />
    <List heading="Good to know" items={model.notes} />
    <Frames name={model.name} sheet={model.image_url} />
  </>
);

const CaptureFacts = ({ capture }: { capture: Capture }) => (
  <>
    <List heading="What to take from it" items={capture.take} />
    {capture.recording !== null && (
      <Frames name={capture.name} sheet={capture.recording.moment.url} />
    )}
    <List
      heading="Prefabs that do this"
      items={capture.prefabs.map(({ id, name }) => `[${name}](/references/${id})`)}
    />
  </>
);

const rowsOf = (reference: ReferenceDetail) => {
  switch (reference.kind) {
    case "capture": {
      return captureRows(reference);
    }

    case "prefab": {
      return prefabRows(reference);
    }

    default: {
      return modelRows(reference);
    }
  }
};

/** Everything a reference says about itself beyond its name, one stretch of it for each kind. */
export const ReferenceFacts = ({
  onSeek,
  reference,
}: {
  onSeek: (seconds: number) => void;
  reference: ReferenceDetail;
}) => (
  <div className="animate-in fade-in-0 space-y-8 text-(length:--text-ui) duration-200">
    <Rows rows={rowsOf(reference)} />
    <Timings timings={reference.timings} onSeek={onSeek} />
    {reference.kind === "capture" && <CaptureFacts capture={reference} />}
    {reference.kind === "prefab" && <PrefabFacts prefab={reference} />}
    {reference.kind === "model" && <ModelFacts model={reference} />}
  </div>
);
