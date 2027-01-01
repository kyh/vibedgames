import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

import { z } from "zod";

import { defineCommand } from "./cli.ts";
import { zeroHome } from "./env.ts";
import { FILM_PAGE } from "./film-page.ts";
import { asJsonObject, asString, parseJson } from "./json.ts";
import { log } from "./log.ts";
import { path } from "./node-path.ts";
import { onPath } from "./preflight.ts";
import { blackboard } from "./state.ts";

const PIECE = 3 * 512 * 1024;

const filmed = z
  .object({ bytes: z.number(), mimeType: z.string(), seconds: z.number(), sound: z.boolean() })
  .nullable();

const fail = (problem: string) => {
  log.error(problem);
  process.exit(1);
};

const playtest = (session: string, args: string[]) => {
  const res = spawnSync(
    "vg",
    ["playtest", ...(session === "" ? [] : ["--session", session]), ...args],
    { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024, timeout: 180_000 },
  );

  return res.status === 0
    ? res.stdout
    : fail(`vg playtest ${args[0]} failed: ${(res.stderr || res.stdout || "").trim()}`);
};

const inPage = (session: string, call: string) => {
  const answer = asJsonObject(
    parseJson(
      playtest(session, [
        "eval",
        `window.__FILM__ ? window.__FILM__.${call} : "no camera"`,
        "--json",
      ]),
    ),
  );

  const result = asJsonObject(answer?.data)?.result ?? null;

  return result === "no camera"
    ? fail("This page has no camera. Open it with `vgz film open <url>`.")
    : result;
};

const open = (session: string, url: string) => {
  const home = zeroHome();
  const dir = home ?? fail("This command is for the agents Zero runs.");
  const camera = path.join(blackboard(dir).dir, "bin", "film.js");

  mkdirSync(path.dirname(camera), { recursive: true });
  writeFileSync(camera, FILM_PAGE);
  log.log(playtest(session, ["--init-script", camera, "open", url]).trim());
};

const start = (session: string) => {
  const size = z.array(z.number()).nullable().parse(inPage(session, "frame()"));

  if (size === null) {
    fail("Already filming.");

    return;
  }

  // WARNING: sharing the tab puts a bar over the page's bottom until the page gets its size again.
  playtest(session, ["set", "viewport", ...size.map(String)]);
  log.log(asString(inPage(session, "start()")) ?? "");
};

const save = (session: string, file: string) => {
  const film = filmed.parse(inPage(session, "stop()"));

  if (film === null) {
    fail("Nothing was being filmed. A page that reloads loses its film.");

    return;
  }

  const pieces: Buffer[] = [];

  for (let from = 0; from < film.bytes; from += PIECE) {
    pieces.push(Buffer.from(asString(inPage(session, `read(${from}, ${PIECE})`)) ?? "", "base64"));
  }

  const target = path.resolve(file);
  const raw = `${target}.raw`;

  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(onPath("ffmpeg") ? raw : target, Buffer.concat(pieces));

  if (onPath("ffmpeg")) {
    const args = ["-v", "error", "-y", "-i", raw, "-c:a", "aac", "-b:a", "192k"];

    const picture = film.mimeType.includes("avc1") ? "copy" : "libx264";

    args.push("-c:v", picture, "-movflags", "+faststart", "-f", "mp4", target);

    const res = spawnSync("ffmpeg", args, { encoding: "utf-8" });

    if (res.status !== 0) {
      fail(`ffmpeg could not finish the film, which is in ${raw}: ${res.stderr.trim()}`);
    }

    rmSync(raw);
  }

  log.log(
    `Saved ${film.seconds.toFixed(1)} s to ${target}.${film.sound ? "" : " The game sent nothing to the speakers through Web Audio, so it is silent."}`,
  );
};

export const filmCommand = defineCommand({
  args: {
    action: { description: "open, start or stop.", type: "positional" },
    session: { default: "", description: "The `vg playtest` session to film.", type: "string" },
    target: {
      description: "For open: the game's address. For stop: the file, such as run.mp4.",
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
        start(session);

        return;
      }

      case "stop": {
        save(session, target === "" ? fail("Name the file, such as run.mp4.") : target);

        return;
      }

      default: {
        fail("Use open, start or stop.");
      }
    }
  },
});
