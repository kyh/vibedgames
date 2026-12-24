import { appendFileSync, rmSync, writeFileSync } from "node:fs";

import { frameCount, mp4Next, mp4Start, UnreadableVideoError } from "./mp4.ts";
import { repeatWhile } from "./repeat-while.ts";
import { refusal, steamRequest } from "./steam-web.ts";
import type { SteamOptions } from "./steam-web.ts";

const MAX_HEIGHT = 720;
const MAX_SECONDS = 600;
const PIECES_AT_ONCE = 4;
const TRIES = 3;
const STILLS = 12;

interface Playlist {
  start: string;
  pieces: string[];
  seconds: number;
}

interface SavedTrailer {
  seconds: number;
  frames: number[];
}

const fetchPiece = async (url: string, options: SteamOptions, tries = TRIES) => {
  try {
    const response = await steamRequest(url, options);

    if (response.status === 404 || response.status === 403) {
      throw new UnreadableVideoError();
    }

    if (!response.ok) {
      throw refusal(response.status);
    }

    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    if (tries <= 1 || error instanceof UnreadableVideoError || options.signal?.aborted === true) {
      throw error;
    }

    return await fetchPiece(url, options, tries - 1);
  }
};

const fetchLines = async (url: string, options: SteamOptions) =>
  new TextDecoder().decode(await fetchPiece(url, options)).split(/\r?\n/u);

const attribute = (line: string, name: string) => {
  const [, value = ""] = line.split(`${name}=`);

  return value.startsWith('"') ? (value.split('"')[1] ?? "") : (value.split(",")[0] ?? "");
};

const streamsIn = (lines: string[], url: string) => {
  const variants = lines.flatMap((line, index) => {
    const uri = lines[index + 1] ?? "";

    return line.startsWith("#EXT-X-STREAM-INF:") && uri !== ""
      ? [
          {
            height: Number(attribute(line, "RESOLUTION").split("x")[1]) || 0,
            url: new URL(uri, url).href,
          },
        ]
      : [];
  });

  const bySize = variants.toSorted((a, b) => b.height - a.height);
  const sound = lines.find((line) => line.startsWith("#EXT-X-MEDIA:TYPE=AUDIO"));
  const soundUri = sound === undefined ? "" : attribute(sound, "URI");

  return {
    audio: soundUri === "" ? null : new URL(soundUri, url).href,
    video: bySize.find(({ height }) => height <= MAX_HEIGHT) ?? bySize.at(-1),
  };
};

const playlist = async (url: string, options: SteamOptions) => {
  const lines = await fetchLines(url, options);
  const map = lines.find((line) => line.startsWith("#EXT-X-MAP:"));
  const lengths = lines.filter((line) => line.startsWith("#EXTINF:"));

  return {
    pieces: lines
      .filter((line) => line !== "" && !line.startsWith("#"))
      .map((line) => new URL(line, url).href),
    seconds: lengths.reduce((sum, line) => sum + Number(line.slice(8).split(",")[0]), 0),
    start: map === undefined ? "" : new URL(attribute(map, "URI"), url).href,
  } satisfies Playlist;
};

const evenFrames = (total: number) =>
  Array.from({ length: STILLS }, (_, index) => Math.floor(((index + 0.5) / STILLS) * total));

const save = async (url: string, file: string, options: SteamOptions) => {
  const streams = streamsIn(await fetchLines(url, options), url);

  if (streams.video === undefined) {
    return null;
  }

  const video = await playlist(streams.video.url, options);
  const audio = streams.audio === null ? null : await playlist(streams.audio, options);

  if (video.start === "" || video.seconds === 0 || video.seconds > MAX_SECONDS) {
    return null;
  }

  const pieces = async (videoUrl: string, audioUrl: string | undefined) => {
    const [picture, sound] = await Promise.all([
      fetchPiece(videoUrl, options),
      audioUrl === undefined || audioUrl === "" ? null : fetchPiece(audioUrl, options),
    ]);

    return { audio: sound, video: picture };
  };

  writeFileSync(file, mp4Start(await pieces(video.start, audio?.start), video.seconds));

  let total = 0;

  await repeatWhile(async (round) => {
    const at = round * PIECES_AT_ONCE;

    const batch = await Promise.all(
      video.pieces
        .slice(at, at + PIECES_AT_ONCE)
        .map(async (piece, index) => await pieces(piece, audio?.pieces[at + index])),
    );

    for (const next of batch) {
      appendFileSync(file, mp4Next(next));
      total += frameCount(next.video);
    }

    return at + PIECES_AT_ONCE < video.pieces.length;
  });

  return {
    frames: evenFrames(total),
    seconds: Math.round(video.seconds),
  } satisfies SavedTrailer;
};

/**
 * Saves the trailer that an HLS playlist describes to `file`, as one MP4 with sound at up to
 * 720p. Null when it is not a trailer the factory can save, such as one over ten minutes.
 */
export const saveTrailer = async (url: string, file: string, options: SteamOptions) => {
  try {
    return await save(url, file, options);
  } catch (error) {
    if (error instanceof UnreadableVideoError) {
      rmSync(file, { force: true });

      return null;
    }

    throw error;
  }
};
