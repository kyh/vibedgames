import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";

import { z } from "zod";

import { defineCommand } from "./cli.ts";
import { zeroHome } from "./env.ts";
import { FILM_PAGE, TONE_SECONDS } from "./film-page.ts";
import { asJsonObject, asString, parseJson } from "./json.ts";
import { log } from "./log.ts";
import { path } from "./node-path.ts";
import { onPath } from "./preflight.ts";
import { blackboard } from "./state.ts";

const FPS = 60;

const PER_SECOND = 500;

const SAMPLES = 96;

const take = z.object({ file: z.string() });

const sound = z.object({ data: z.string(), delay: z.number(), heard: z.boolean() }).nullable();

const fail = (problem: string) => {
  log.error(problem);
  process.exit(1);
};

const run = (command: string, args: string[], onFail?: () => void) => {
  const res = spawnSync(command, args, { maxBuffer: 256 * 1024 * 1024, timeout: 300_000 });
  const said = [res.error?.message, res.stderr, res.stdout].map((part) => String(part ?? ""));

  if (res.status !== 0) {
    onFail?.();
  }

  return res.status === 0
    ? res.stdout
    : fail(`${command} ${args[0]} failed: ${said.join(" ").trim().slice(-600)}`);
};

const playtest = (session: string, args: string[], onFail?: () => void) =>
  String(
    run("vg", ["playtest", ...(session === "" ? [] : ["--session", session]), ...args], onFail),
  );

const inPage = (session: string, call: string) => {
  const script = `window.__FILM__ ? window.__FILM__.${call} : "no camera"`;
  const answer = asJsonObject(parseJson(playtest(session, ["eval", script, "--json"])));

  return asJsonObject(answer?.data)?.result ?? null;
};

const studio = (name: string) => {
  const home = zeroHome() ?? fail("This command is for the agents Zero runs.");
  const dir = path.join(blackboard(home).dir, "bin");

  mkdirSync(dir, { recursive: true });

  return path.join(dir, name);
};

const noteOf = (session: string) => studio(`film-${session.replaceAll(/\W/gu, "_")}.json`);

const open = (session: string, url: string) => {
  const camera = studio("film.js");

  writeFileSync(camera, FILM_PAGE);
  log.log(playtest(session, ["--init-script", camera, "open", url]).trim());
};

const start = (session: string, target: string) => {
  const file = path.resolve(target);

  if (!onPath("ffmpeg")) {
    fail("Filming needs ffmpeg, which is not installed here.");
  }

  const answer = inPage(session, "start()");

  if (answer !== "filming") {
    fail(
      answer === "no camera"
        ? "This page has no camera. Open it with `vgz film open <url>`."
        : "Already filming.",
    );
  }

  mkdirSync(path.dirname(file), { recursive: true });
  playtest(session, ["record", "start", `${file}.raw.mp4`, "--fps", String(FPS)], () => {
    inPage(session, "stop()");
  });

  inPage(session, "mark()");
  writeFileSync(noteOf(session), JSON.stringify({ file } satisfies z.infer<typeof take>));
  log.log("Filming. Play now.");
};

const decode = (file: string, format: string) =>
  run("ffmpeg", ["-v", "error", "-t", "20", "-i", file, ...format.split(" "), "-"]);

/** Where the first mark of about a length ends, or null when there is none. */
export const afterMark = (marked: readonly boolean[], shortest: number, longest: number) => {
  let length = 0;

  for (const [at, here] of marked.entries()) {
    if (!here && length >= shortest && length <= longest) {
      return at;
    }

    length = here ? length + 1 : 0;
  }

  return null;
};

const pictureStart = (file: string) => {
  const pixels = decode(file, `-vf fps=${FPS},crop=16:16:8:8,scale=1:1 -pix_fmt rgb24 -f rawvideo`);

  const marked = Array.from({ length: pixels.length / 3 }, (_, n) => {
    const [red = 0, green = 0, blue = 0] = pixels.subarray(n * 3, n * 3 + 3);

    return red > 180 && green < 90 && blue > 180;
  });

  const frame = afterMark(marked, 2, FPS * 3);

  return frame === null ? null : frame / FPS;
};

const soundStart = (file: string) => {
  const bytes = decode(
    file,
    `-ac 1 -ar ${PER_SECOND * SAMPLES} -af ${"highpass=f=17000,".repeat(3)}anull -f s16le`,
  );

  const marked = Array.from({ length: Math.floor(bytes.length / (SAMPLES * 2)) }, (_, n) =>
    Array.from({ length: SAMPLES }, (_sample, i) => bytes.readInt16LE((n * SAMPLES + i) * 2)).some(
      (level) => Math.abs(level) > 1200,
    ),
  );

  const at = afterMark(
    marked,
    PER_SECOND * (TONE_SECONDS - 0.05),
    PER_SECOND * (TONE_SECONDS + 0.05),
  );

  return at === null ? null : at / PER_SECOND;
};

const stop = (session: string) => {
  const note = noteOf(session);

  if (!existsSync(note)) {
    fail("Nothing is being filmed in this session.");
  }

  const { file } = take.parse(JSON.parse(readFileSync(note, "utf-8")));
  const picture = `${file}.raw.mp4`;
  const audio = `${file}.raw.webm`;
  const answer = inPage(session, "stop()");

  playtest(session, ["record", "stop"]);
  rmSync(note);

  const heard = sound.parse(asString(answer) === undefined ? answer : null);

  writeFileSync(audio, Buffer.from(heard?.data ?? "", "base64"));

  const seenFrom = pictureStart(picture);
  const heardFrom = heard === null || heard.data === "" ? null : soundStart(audio);

  if (heard === null || seenFrom === null || heardFrom === null) {
    renameSync(picture, file);
    rmSync(audio);
    log.log(
      `Saved ${file} without sound. ${heard?.data === "" ? "A page is silent until the first key or click." : "That happens when the page reloads while it is filmed."}`,
    );

    return;
  }

  const inputs = ["-ss", String(seenFrom), "-i", picture, "-ss", String(heardFrom), "-i", audio];

  const late = Math.max(0, Math.round(heard.delay * 1000));

  const output = `-af adelay=${late}:all=1 -map 0:v -map 1:a -c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart`;

  run("ffmpeg", ["-v", "error", "-y", ...inputs, ...output.split(" "), file], () => {
    log.error(`The picture is still in ${picture} and the sound in ${audio}.`);
  });
  rmSync(picture);
  rmSync(audio);
  log.log(
    `Saved ${file}.${heard.heard ? "" : " It is silent: the game sent nothing to the speakers through Web Audio."}`,
  );
};

export const filmCommand = defineCommand({
  args: {
    action: { description: "open, start or stop.", type: "positional" },
    session: { default: "", description: "The `vg playtest` session to film.", type: "string" },
    target: {
      description: "For open: the game's address. For start: the file, such as run.mp4.",
      required: false,
      type: "positional",
    },
  },
  meta: {
    description: "For agents: film the game with its sound, in a hidden and muted browser.",
    name: "film",
  },
  run: (args) => {
    const session = args.option("session");
    const target = args.positional("target");

    switch (args.positional("action")) {
      case "open": {
        open(session, target === "" ? fail("Give the game's address.") : target);

        return;
      }

      case "start": {
        start(session, target === "" ? fail("Name the file, such as run.mp4.") : target);

        return;
      }

      case "stop": {
        stop(session);

        return;
      }

      default: {
        fail("Use open, start or stop.");
      }
    }
  },
});
