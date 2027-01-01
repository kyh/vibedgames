import type { ManagedReference } from "@repo/contract/references/references-schema";

type Capture = Pick<
  Extract<ManagedReference["reference"], { kind: "capture" }>,
  "credit" | "prefabs" | "tags" | "take" | "timings"
>;

const TIMING = /^(?<at>\d+)\s*(?:ms)?[\s:]+(?<what>\S.*)$/u;

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

const words = (text: string) => text.split(/[\s,]+/u).filter((word) => word !== "");

/** The tags and timings of any reference as the edit form shows them. */
export const aboutToText = ({ tags, timings }: Pick<Capture, "tags" | "timings">) => ({
  tags: tags.join(", "),
  timings: timings.map(({ at_ms: at, what }) => `${at} ${what}`).join("\n"),
});

/** What only a capture has, as the edit form shows it: words on one line, or one item a line. */
export const captureToText = ({ credit, prefabs, take }: Omit<Capture, "tags" | "timings">) => ({
  creator: credit?.name ?? "",
  creatorUrl: credit?.url ?? "",
  license: credit?.license ?? "",
  prefabs: prefabs.join(", "),
  take: take.join("\n"),
});

const creditOf = (text: Record<"creator" | "creatorUrl" | "license", string>) => {
  const name = text.creator.trim();
  const url = text.creatorUrl.trim();
  const license = text.license.trim();

  if ((name === "") !== (url === "")) {
    throw new Error("Give the creator both a name and a link, or neither");
  }

  if (name === "") {
    return null;
  }

  return license === "" ? { name, url } : { license, name, url };
};

/** The tags and timings of any reference, read back from its form. Throws naming what it cannot read. */
export const textToAbout = (text: ReturnType<typeof aboutToText>) => ({
  tags: words(text.tags.toLowerCase()),
  timings: lines(text.timings).map((line) => {
    const { at, what } = TIMING.exec(line)?.groups ?? {};

    if (at === undefined || what === undefined) {
      throw new Error(`Start each timing with its milliseconds, as in "120 Hit lands": ${line}`);
    }

    return { at_ms: Number(at), what };
  }),
});

/** What only a capture has, read back from its form. Throws naming what it cannot read. */
export const textToCapture = (text: ReturnType<typeof captureToText>) => ({
  credit: creditOf(text),
  prefabs: words(text.prefabs),
  take: lines(text.take),
});
