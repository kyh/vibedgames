import type { SteamReply } from "./steam.test-utils.ts";

const box = (type: string, ...children: Buffer[]) => {
  const body = Buffer.concat(children);
  const size = Buffer.alloc(4);

  size.writeUInt32BE(body.length + 8);

  return Buffer.concat([size, Buffer.from(type), body]);
};

const words = (...values: number[]) => {
  const bytes = Buffer.alloc(values.length * 4);

  for (const [index, value] of values.entries()) {
    bytes.writeUInt32BE(value, index * 4);
  }

  return bytes;
};

const initSegment = () =>
  Buffer.concat([
    box("ftyp", Buffer.from("isom")),
    box(
      "moov",
      box("mvhd", words(0, 0, 0, 1000, 0, 2)),
      box("trak", box("tkhd", words(0, 0, 0, 1, 0))),
      box("mvex", box("trex", words(0, 1, 1, 0, 0, 0))),
    ),
  ]);

const mediaSegment = (frames: number, data: string) =>
  Buffer.concat([
    box(
      "moof",
      box("mfhd", words(0, 1)),
      box("traf", box("tfhd", words(0, 1)), box("trun", words(0, frames))),
    ),
    box("mdat", Buffer.from(data)),
  ]);

const MASTER = `#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",URI="audio.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=9,RESOLUTION=1920x1080,AUDIO="a"
1080.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=5,RESOLUTION=1280x720,AUDIO="a"
720.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=640x360,AUDIO="a"
360.m3u8
`;

const playlist = (name: string) => `#EXTM3U
#EXT-X-MAP:URI="${name}-init.m4s"
#EXTINF:3.0,
${name}-1.m4s
#EXTINF:3.0,
${name}-2.m4s
#EXT-X-ENDLIST
`;

/** Steam's answer for a file of a trailer: two pieces of 90 frames and 3 seconds each. */
export const trailerReply: (url: URL) => SteamReply = (url) => {
  const file = url.pathname.split("/").at(-1) ?? "";

  if (file === "master.m3u8") {
    return { text: MASTER };
  }

  if (file.endsWith(".m3u8")) {
    return { text: playlist(file.replace(".m3u8", "")) };
  }

  return { bytes: file.endsWith("-init.m4s") ? initSegment() : mediaSegment(90, `<${file}>`) };
};
