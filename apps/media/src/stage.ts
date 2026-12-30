import { isMediaUrl } from "@repo/contract/generate/media-hosts";
import type { recipeJobFile } from "@repo/contract/asset/recipe-job-wire";
import type { z } from "zod";
import { z as zod } from "zod";

import { JobFailureError } from "./job-failure.ts";

const EXT = /\.(?<ext>[a-z0-9]{1,8})$/iu;

const TYPE_EXT = {
  "application/x-tar": "tar",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/wave": "wav",
  "audio/x-wav": "wav",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "model/gltf+json": "gltf",
  "model/gltf-binary": "glb",
  "video/mp4": "mp4",
  "video/webm": "webm",
} as const satisfies Record<string, string>;

const EXT_BY_TYPE: ReadonlyMap<string, string> = new Map(Object.entries(TYPE_EXT));

const extensionOf = (url: string, contentType: string | null) => {
  const fromPath = EXT.exec(new URL(url).pathname)?.groups?.ext?.toLowerCase();
  const type = (contentType ?? "").split(";")[0]?.trim() ?? "";
  const fromType = EXT_BY_TYPE.get(type) ?? null;

  return fromPath ?? fromType;
};

const ascii = (bytes: Uint8Array, from: number, to: number) =>
  String.fromCodePoint(...bytes.subarray(from, to));

const sniffExtension = (head: Uint8Array) => {
  const magic = [
    ["glb", ascii(head, 0, 4) === "glTF"],
    ["fbx", ascii(head, 0, 18) === "Kaydara FBX Binary"],
    ["png", ascii(head, 1, 4) === "PNG"],
    ["jpg", head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff],
    ["webp", ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP"],
    ["wav", ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WAVE"],
    ["ogg", ascii(head, 0, 4) === "OggS"],
    ["mp3", ascii(head, 0, 3) === "ID3" || (head[0] === 0xff && (head[1] ?? 0) >= 0xe0)],
    ["mp4", ascii(head, 4, 8) === "ftyp"],
    ["webm", head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3],
    ["gltf", ascii(head, 0, 1) === "{"],
  ] as const;

  return magic.find(([, hit]) => hit)?.[0] ?? "bin";
};

const toBytes = (read: ReadableStreamReadResult<unknown>) => {
  if (read.value instanceof Uint8Array) {
    return read.value;
  }

  return read.value instanceof ArrayBuffer ? new Uint8Array(read.value) : new Uint8Array();
};

/** Reads a stream's first chunk, and gives back a stream that still starts with it. */
export const peek = async (body: ReadableStream<unknown>) => {
  const reader = body.getReader();
  const first = await reader.read();
  const head = toBytes(first);

  const stream = new ReadableStream<Uint8Array>({
    cancel: async (reason) => {
      await reader.cancel(reason);
    },
    pull: async (controller) => {
      const next = await reader.read();

      if (next.done) {
        controller.close();
      } else {
        controller.enqueue(toBytes(next));
      }
    },
    start: (controller) => {
      if (first.done) {
        controller.close();
      } else {
        controller.enqueue(head);
      }
    },
  });

  return { head, stream };
};

/** The `error` a container answered with, or its status. */
export const errorText = async (res: Response) => {
  try {
    const body = zod.object({ error: zod.string() }).safeParse(await res.json());

    return body.data?.error ?? `${res.status}`;
  } catch {
    return `${res.status}`;
  }
};

type StageInput = z.infer<typeof recipeJobFile>;

const readStored = async (bucket: R2Bucket, key: string, file: StageInput) => {
  const object = await bucket.get(key);

  if (!object) {
    throw new JobFailureError(
      `${file.field}: ${file.url} is not stored: never uploaded, or expired.`,
    );
  }

  return {
    body: object.body,
    contentType: object.httpMetadata?.contentType ?? null,
    url: file.url,
  };
};

const fetchMedia = async (file: StageInput) => {
  if (!isMediaUrl(file.url)) {
    throw new JobFailureError(`${file.field}: only media-host URLs can be read.`);
  }

  const res = await fetch(file.url);

  if (!isMediaUrl(res.url || file.url)) {
    throw new JobFailureError(`${file.field}: ${file.url} redirected off the media hosts.`);
  }

  if (!res.ok || !res.body) {
    throw new JobFailureError(`${file.field}: fetching ${file.url} failed (${res.status}).`);
  }

  return {
    body: res.body,
    contentType: res.headers.get("content-type"),
    url: res.url || file.url,
  };
};

/**
 * Opens one input, from R2 when it is stored there and else from its media host, and hands it to
 * `put` under a name with the extension its URL, content type or first bytes give it; returns that
 * name.
 */
export const stageFile = async (
  bucket: R2Bucket,
  file: StageInput,
  index: number,
  put: (name: string, body: ReadableStream<Uint8Array>) => Promise<Response>,
) => {
  const input = await (file.key === undefined
    ? fetchMedia(file)
    : readStored(bucket, file.key, file));

  const known = extensionOf(input.url, input.contentType);
  const { head, stream } = await peek(input.body);
  const name = `${file.field}-${index}.${known ?? sniffExtension(head)}`;
  const answer = await put(name, stream);

  if (!answer.ok) {
    throw new JobFailureError(`${file.field}: ${await errorText(answer)}`);
  }

  return name;
};

/** Groups staged names by field: a list for `_urls` fields, one name for the rest. */
export const byField = (staged: readonly { field: string; name: string }[]) => {
  const singles: Record<string, string> = {};
  const lists: Record<string, string[]> = {};

  for (const { field, name } of staged) {
    if (field.endsWith("_urls")) {
      lists[field] = [...(lists[field] ?? []), name];
    } else {
      singles[field] = name;
    }
  }

  return { ...singles, ...lists };
};

/** A job that ran past its time cap. */
export class CapError extends JobFailureError {
  constructor(cap: number) {
    super(`The job passed its ${cap} s cap and was stopped.`);
    this.name = "CapError";
  }
}

/** Runs `run` and fails it with a CapError once `cap` seconds pass; `beginCommit` checks time is left. */
export const withinCap = async <T>(cap: number, run: (beginCommit: () => number) => Promise<T>) => {
  const deadline = Date.now() + cap * 1000;
  const timeout = () => new CapError(cap);
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  // oxlint-disable-next-line promise/avoid-new -- the cap is a timer, which has no promise form here
  const overrun = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(timeout());
    }, cap * 1000);
  });

  const work = run(() => {
    if (expired || Date.now() >= deadline) {
      throw timeout();
    }

    clearTimeout(timer);

    return deadline;
  });

  try {
    return await Promise.race([work, overrun]);
  } finally {
    clearTimeout(timer);
  }
};
