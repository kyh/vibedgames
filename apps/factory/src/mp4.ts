const HEADER = 8;
const TRACK_ID_BYTES = 4;
const VIDEO_TRACK = 1;
const AUDIO_TRACK = 2;

/** A video that is not laid out as a fragmented MP4. */
export class UnreadableVideoError extends Error {
  override name = "UnreadableVideoError";
}

interface Box {
  type: string;
  bytes: Uint8Array;
}

/** The same part of a trailer from its video stream and, if it has sound, its audio stream. */
export interface Mp4Tracks {
  video: Uint8Array;
  audio: Uint8Array | null;
}

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const uint32 = (value: number) => {
  const bytes = new Uint8Array(4);

  view(bytes).setUint32(0, value);

  return bytes;
};

const concat = (parts: Uint8Array[]) => {
  const bytes = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let at = 0;

  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }

  return bytes;
};

const boxesIn = (bytes: Uint8Array) => {
  const boxes: Box[] = [];
  let at = 0;

  while (at + HEADER <= bytes.length) {
    const size = view(bytes).getUint32(at);

    if (size < HEADER || at + size > bytes.length) {
      throw new UnreadableVideoError();
    }

    boxes.push({
      bytes: bytes.slice(at, at + size),
      type: String.fromCodePoint(...bytes.slice(at + 4, at + HEADER)),
    });
    at += size;
  }

  return boxes;
};

const childrenOf = (box: Box) => boxesIn(box.bytes.slice(HEADER));

const box = (type: string, children: Uint8Array[]) => {
  const body = concat(children);
  const name = Uint8Array.from(type, (letter) => letter.codePointAt(0) ?? 0);

  return { bytes: concat([uint32(HEADER + body.length), name, body]), type } satisfies Box;
};

const find = (boxes: Box[], type: string) => {
  const found = boxes.find((entry) => entry.type === type);

  if (found === undefined) {
    throw new UnreadableVideoError();
  }

  return found;
};

const withUint32 = (source: Box, at: number, value: number) => {
  const bytes = new Uint8Array(source.bytes);

  view(bytes).setUint32(at, value);

  return { bytes, type: source.type } satisfies Box;
};

const withChildren = (source: Box, change: (child: Box) => Box) =>
  box(
    source.type,
    childrenOf(source).map((child) => change(child).bytes),
  );

const trackIdAt = (header: Box) => (header.bytes[HEADER] === 1 ? 28 : 20);

const trackOf = (init: Uint8Array, id: number) => {
  const movie = childrenOf(find(boxesIn(init), "moov"));

  return {
    defaults: withUint32(find(childrenOf(find(movie, "mvex")), "trex"), HEADER + 4, id),
    track: withChildren(find(movie, "trak"), (child) =>
      child.type === "tkhd" ? withUint32(child, trackIdAt(child), id) : child,
    ),
  };
};

/** The start of one MP4 with the tracks in it, given their initialization segments. */
export const mp4Start = ({ audio, video }: Mp4Tracks, seconds: number) => {
  const top = boxesIn(video);
  const header = find(childrenOf(find(top, "moov")), "mvhd");

  const tracks = [
    trackOf(video, VIDEO_TRACK),
    ...(audio === null ? [] : [trackOf(audio, AUDIO_TRACK)]),
  ];

  const timescale = view(header.bytes).getUint32(header.bytes[HEADER] === 1 ? 28 : 20);
  const duration = box("mehd", [uint32(0), uint32(Math.round(seconds * timescale))]);

  return concat([
    find(top, "ftyp").bytes,
    box("moov", [
      withUint32(header, header.bytes.length - TRACK_ID_BYTES, AUDIO_TRACK + 1).bytes,
      ...tracks.map(({ track }) => track.bytes),
      box("mvex", [duration.bytes, ...tracks.map(({ defaults }) => defaults.bytes)]).bytes,
    ]).bytes,
  ]);
};

const fragments = (segment: Uint8Array, id: number) =>
  boxesIn(segment)
    .filter(({ type }) => type === "moof" || type === "mdat")
    .map((entry) =>
      entry.type === "moof"
        ? withChildren(entry, (part) =>
            part.type === "traf"
              ? withChildren(part, (child) =>
                  child.type === "tfhd" ? withUint32(child, HEADER + 4, id) : child,
                )
              : part,
          ).bytes
        : entry.bytes,
    );

/** The next stretch of the MP4 that `mp4Start` began, given a media segment of each track. */
export const mp4Next = ({ audio, video }: Mp4Tracks) =>
  concat([
    ...fragments(video, VIDEO_TRACK),
    ...(audio === null ? [] : fragments(audio, AUDIO_TRACK)),
  ]);

/** How many frames a video media segment has. */
export const frameCount = (segment: Uint8Array) =>
  boxesIn(segment)
    .filter(({ type }) => type === "moof")
    .flatMap(childrenOf)
    .filter(({ type }) => type === "traf")
    .flatMap(childrenOf)
    .filter(({ type }) => type === "trun")
    .reduce((sum, { bytes }) => sum + view(bytes).getUint32(HEADER + 4), 0);
