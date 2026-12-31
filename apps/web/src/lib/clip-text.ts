import type { ManagedReference } from "@repo/contract/references/references-schema";

type Clip = Pick<
  Extract<ManagedReference["reference"], { kind: "clip" }>,
  "effects" | "tags" | "take" | "timings"
>;

const TIMING = /^(?<at>\d+)\s*(?:ms)?[\s:]+(?<what>\S.*)$/u;

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

const words = (text: string) => text.split(/[\s,]+/u).filter((word) => word !== "");

/** A clip's lists as the edit form shows them: words on one line, or one item a line. */
export const clipToText = ({ effects, tags, take, timings }: Clip) => ({
  effects: effects.join(", "),
  tags: tags.join(", "),
  take: take.join("\n"),
  timings: timings.map(({ at_ms: at, what }) => `${at} ${what}`).join("\n"),
});

/** The form's text back as a clip's lists. Throws naming a timing line it cannot read. */
export const textToClip = (text: ReturnType<typeof clipToText>) => ({
  effects: words(text.effects),
  tags: words(text.tags.toLowerCase()),
  take: lines(text.take),
  timings: lines(text.timings).map((line) => {
    const { at, what } = TIMING.exec(line)?.groups ?? {};

    if (at === undefined || what === undefined) {
      throw new Error(`Start each timing with its milliseconds, as in "120 Hit lands": ${line}`);
    }

    return { at_ms: Number(at), what };
  }),
});
