import { encodePng } from "@repo/asset-tools";

const SIDE = 32;

const png = () =>
  encodePng({
    data: new Uint8Array(SIDE * SIDE * 4).map((_, index) => (index % 4 === 1 ? 0 : 255)),
    height: SIDE,
    width: SIDE,
  });

const SAMPLE_RATE = 8000;

const wav = () => {
  const samples = SAMPLE_RATE / 4;
  const buffer = Buffer.alloc(44 + samples);

  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + samples, 4);
  buffer.write("WAVEfmt ", 8, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE, 28);
  buffer.writeUInt16LE(1, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(samples, 40);
  buffer.fill(128, 44);

  return buffer;
};

/** Stand-ins for what generation returns, served by the mock and written by the `vg` shim. */
export const PLACEHOLDERS = {
  glb: { bytes: () => Buffer.from("glTF"), type: "model/gltf-binary" },
  mp4: { bytes: () => Buffer.alloc(0), type: "video/mp4" },
  png: { bytes: png, type: "image/png" },
  wav: { bytes: wav, type: "audio/wav" },
} as const;

export type PlaceholderKind = keyof typeof PLACEHOLDERS;

export const isPlaceholderKind = (value: string): value is PlaceholderKind =>
  Object.hasOwn(PLACEHOLDERS, value);

/** Which placeholder a generation tool or `vg generate` subcommand produces. */
export const placeholderFor = (name: string) => {
  if (/music|sound|speech/u.test(name)) {
    return "wav" satisfies PlaceholderKind;
  }

  if (/video/u.test(name)) {
    return "mp4" satisfies PlaceholderKind;
  }

  if (/3d/u.test(name)) {
    return "glb" satisfies PlaceholderKind;
  }

  return "png" satisfies PlaceholderKind;
};
