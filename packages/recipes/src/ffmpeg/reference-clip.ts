import path from "node:path";

import type { RecipeInput } from "@repo/contract/asset/recipe-schema";
import { MAX_REFERENCE_SECONDS, REFERENCE_CLIP_FILES } from "@repo/contract/asset/recipe-schema";

import type { RecipeContext } from "../recipe.ts";
import { need, one, RecipeError } from "../recipe.ts";
import { probe, roundTo } from "./probe.ts";

type Context = RecipeContext<RecipeInput<"reference-clip">>;

interface Sheet {
  columns: number;
  frames: number;
  fps: number;
  start: number;
  cellWidth: number;
}

const OVERVIEW_FRAMES = 16;
const OVERVIEW_COLUMNS = 4;
const MOMENT_FRAMES = 20;
const MOMENT_COLUMNS = 5;
const MOMENT_FPS = 30;
const LEAD_SECONDS = 0.2;
const MAX_WIDTH = 1280;

const CHANGE = /pts_time:(?<t>[\d.]+)\s+lavfi\.signalstats\.YDIF=(?<change>[\d.]+)/gu;

const biggestChange = (metadata: string) => {
  let best = { change: 0, t: 0 };

  for (const { groups } of metadata.matchAll(CHANGE)) {
    const frame = { change: Number(groups?.change), t: Number(groups?.t) };
    best = frame.change > best.change ? frame : best;
  }

  return best.t;
};

const findMoment = async (ctx: Context, ffmpeg: string, video: string) => {
  const { stdout } = await ctx.run(ffmpeg, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    video,
    "-an",
    "-vf",
    `fps=${MOMENT_FPS},scale=160:-2,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-`,
    "-f",
    "null",
    "-",
  ]);

  return Math.max(0, biggestChange(stdout) - LEAD_SECONDS);
};

const label = (sheet: Sheet) => {
  const ms = `%{eif\\:${sheet.start * 1000}+n*${1000 / sheet.fps}\\:d} ms`;

  return `drawtext=font=Sans:text='${ms}':x=6:y=6:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=5`;
};

const writeSheet = async (
  ctx: Context,
  ffmpeg: string,
  video: string,
  sheet: Sheet,
  name: string,
) => {
  const rows = Math.ceil(sheet.frames / sheet.columns);

  await ctx.run(ffmpeg, [
    "-hide_banner",
    "-y",
    "-ss",
    String(sheet.start),
    "-i",
    video,
    "-an",
    "-vf",
    `fps=${sheet.fps}:start_time=0:round=up,trim=end_frame=${sheet.frames},scale=${sheet.cellWidth}:-2:flags=lanczos,${label(sheet)},tile=${sheet.columns}x${rows}`,
    "-frames:v",
    "1",
    "-q:v",
    "3",
    path.join(ctx.out, name),
  ]);

  return {
    columns: sheet.columns,
    frames: sheet.frames,
    rows,
    start_ms: Math.round(sheet.start * 1000),
    step_ms: roundTo(1000 / sheet.fps, 2),
  };
};

const encode = async (ctx: Context, ffmpeg: string, source: string) => {
  const output = path.join(ctx.out, REFERENCE_CLIP_FILES.video);

  await ctx.run(ffmpeg, [
    "-hide_banner",
    "-y",
    "-i",
    source,
    "-map",
    "0:v:0",
    "-map",
    "0:a:0?",
    "-vf",
    `scale='min(${MAX_WIDTH},iw)':-2:flags=lanczos,fps='min(60,source_fps)'`,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-movflags",
    "+faststart",
    output,
  ]);

  return output;
};

/** Cuts one recording into a small copy, a poster and two frame sheets labelled in milliseconds. */
export const referenceClip = async (ctx: Context) => {
  const ffmpeg = need(ctx.tools.ffmpeg, "ffmpeg");
  const source = one(ctx.files, "video_url");
  const recorded = await probe(ctx, source);

  if (!recorded.hasVideo) {
    throw new RecipeError("That file has no video.");
  }

  if (recorded.duration > MAX_REFERENCE_SECONDS) {
    throw new RecipeError(
      `The recording is ${Math.round(recorded.duration)} s; cut it to one moment of at most ${MAX_REFERENCE_SECONDS} s.`,
    );
  }

  const video = await encode(ctx, ffmpeg, source);
  const info = await probe(ctx, video, true);
  const fps = info.fps ?? MOMENT_FPS;
  const total = info.frames ?? 1;
  const duration = total / fps;
  const momentFps = Math.min(MOMENT_FPS, fps);
  const momentFrames = Math.max(1, Math.min(MOMENT_FRAMES, Math.floor(duration * momentFps)));
  const latest = Math.max(0, duration - momentFrames / momentFps);
  const wanted = ctx.params.moment_seconds ?? (await findMoment(ctx, ffmpeg, video));
  const start = Math.round(Math.min(wanted, latest) * 1000) / 1000;
  const overviewFrames = Math.min(OVERVIEW_FRAMES, total);

  const overview = await writeSheet(
    ctx,
    ffmpeg,
    video,
    {
      cellWidth: 384,
      columns: Math.min(OVERVIEW_COLUMNS, overviewFrames),
      fps: overviewFrames / duration,
      frames: overviewFrames,
      start: 0,
    },
    REFERENCE_CLIP_FILES.overview,
  );

  const moment = await writeSheet(
    ctx,
    ffmpeg,
    video,
    {
      cellWidth: 384,
      columns: Math.min(MOMENT_COLUMNS, momentFrames),
      fps: momentFps,
      frames: momentFrames,
      start,
    },
    REFERENCE_CLIP_FILES.moment,
  );

  await ctx.run(ffmpeg, [
    "-hide_banner",
    "-y",
    "-ss",
    String(Math.min(start + LEAD_SECONDS, latest)),
    "-i",
    video,
    "-frames:v",
    "1",
    "-q:v",
    "3",
    path.join(ctx.out, REFERENCE_CLIP_FILES.poster),
  ]);

  return {
    outputs: [],
    result: {
      duration_ms: Math.round(duration * 1000),
      fps,
      height: info.height,
      moment,
      overview,
      width: info.width,
    },
  };
};
