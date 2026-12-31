import type { JsonValue } from "@repo/contract/json";
import { parseJson } from "@repo/contract/json";
import { ORPCError } from "@orpc/server";

import { MAX_FAL_PLATFORM_JSON_BYTES } from "./limits.ts";

const parseContentLength = (response: Response) => {
  const raw = response.headers.get("content-length");

  if (raw === null || raw.trim().length === 0) {
    return null;
  }

  const length = Number(raw);

  return Number.isFinite(length) && length >= 0 ? length : null;
};

const rejectOversize = (label: string, maxBytes: number): never => {
  throw new ORPCError("BAD_GATEWAY", {
    message: `${label} exceeded ${maxBytes} bytes.`,
  });
};

export const readBytesBounded = async (response: Response, maxBytes: number, label: string) => {
  const declared = parseContentLength(response);

  if (declared !== null && declared > maxBytes) {
    rejectOversize(label, maxBytes);
  }

  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());

    if (bytes.byteLength > maxBytes) {
      rejectOversize(label, maxBytes);
    }

    return bytes;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  for await (const chunk of response.body) {
    if (!(chunk instanceof Uint8Array)) {
      throw new TypeError(`${label} streamed a chunk that is not bytes.`);
    }

    total += chunk.byteLength;

    if (total > maxBytes) {
      rejectOversize(label, maxBytes);
    }

    chunks.push(chunk);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return bytes;
};

const readTextBounded = async (
  response: Response,
  label: string,
  maxBytes = MAX_FAL_PLATFORM_JSON_BYTES,
) => {
  const bytes = await readBytesBounded(response, maxBytes, label);

  return new TextDecoder().decode(bytes);
};

export const readJsonBounded = async (
  response: Response,
  label: string,
  maxBytes = MAX_FAL_PLATFORM_JSON_BYTES,
) => {
  const text = await readTextBounded(response, label, maxBytes);

  try {
    return parseJson(text);
  } catch {
    throw new ORPCError("BAD_GATEWAY", {
      message: `${label} was not valid JSON.`,
    });
  }
};

export const readSseJson = async (
  response: Response,
  label: string,
  maxBytes = MAX_FAL_PLATFORM_JSON_BYTES,
) => {
  const text = await readTextBounded(response, label, maxBytes);
  const events: string[] = [];
  let dataBuf: string[] = [];

  for (const line of text.split(/\r?\n/u)) {
    if (line === "") {
      if (dataBuf.length > 0) {
        events.push(dataBuf.join("\n"));
        dataBuf = [];
      }

      continue;
    }

    if (line.startsWith("data:")) {
      dataBuf.push(line.slice(5).replace(/^ /u, ""));
    }
  }

  if (dataBuf.length > 0) {
    events.push(dataBuf.join("\n"));
  }

  if (events.length === 0) {
    try {
      return parseJson(text);
    } catch {
      throw new ORPCError("BAD_GATEWAY", {
        message: `${label} had no SSE data payload.`,
      });
    }
  }

  let last: JsonValue = null;
  let parsedAny = false;

  for (const event of events) {
    try {
      last = parseJson(event);
      parsedAny = true;
    } catch {
      continue;
    }
  }

  if (!parsedAny) {
    throw new ORPCError("BAD_GATEWAY", {
      message: `${label} SSE data was not valid JSON.`,
    });
  }

  return last;
};

const readErrorSnippet = async (response: Response, label: string) => {
  try {
    const text = await readTextBounded(response, label, 8 * 1024);

    return text.slice(0, 800);
  } catch {
    return "";
  }
};

export const throwProviderError = async (response: Response, label: string) => {
  const text = await readErrorSnippet(response, `${label} error response`);

  if (response.status === 403 && /exhausted balance/iu.test(text)) {
    throw new ORPCError("SERVICE_UNAVAILABLE", {
      data: {
        guidance:
          "Generation is down for everyone until Vibedgames fixes it. Do not retry and do not file it with report_issue. Tell the person, and go on with what needs no generation: skills, Blender and asset tools still work.",
      },
      message:
        "Generation is paused: Vibedgames has run out of credit with its model provider. Your own credits were not charged.",
    });
  }

  throw new ORPCError("BAD_GATEWAY", {
    message: `${label} failed (${response.status}): ${text}`,
  });
};

export const fetchProviderResponse = async ({
  url,
  init,
  label,
  credentialed,
  tolerateHttpError = false,
}: {
  url: string | URL;
  init?: RequestInit;
  label: string;
  credentialed: boolean;
  /**
   * Return non-2xx responses instead of throwing, for callers that must
   * inspect an error response (e.g. billing headers on a failed-job result
   * fetch) before surfacing the failure. Redirects are still refused.
   */
  tolerateHttpError?: boolean;
}) => {
  const response = await fetch(url, { ...init, redirect: "manual" });

  if (response.status >= 300 && response.status < 400) {
    throw new ORPCError("BAD_GATEWAY", {
      message: `${label} returned a ${response.status} redirect; refusing to follow${
        credentialed ? " with credentials" : ""
      }.`,
    });
  }

  if (!response.ok && !tolerateHttpError) {
    await throwProviderError(response, label);
  }

  return response;
};
