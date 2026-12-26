import { concatBytes } from "./git-objects.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const ZERO_HASH = "0".repeat(40);

/** A remote and the token that may push to it, as `git -c http.extraHeader` would send it. */
export interface GitRemote {
  token: string;
  url: string;
}

const pktLine = (text: string) => {
  const bytes = encoder.encode(text);

  return concatBytes([encoder.encode((bytes.byteLength + 4).toString(16).padStart(4, "0")), bytes]);
};

const readPktLines = (bytes: Uint8Array) => {
  const lines: string[] = [];
  let offset = 0;

  while (offset + 4 <= bytes.byteLength) {
    const length = Number.parseInt(decoder.decode(bytes.subarray(offset, offset + 4)), 16);

    if (!Number.isInteger(length) || length < 0) {
      throw new Error("The Git remote sent a malformed reply.");
    }

    if (length < 4) {
      offset += 4;
      continue;
    }

    lines.push(decoder.decode(bytes.subarray(offset + 4, offset + length)));
    offset += length;
  }

  return lines;
};

const authHeaders = (remote: GitRemote) => ({ Authorization: `Bearer ${remote.token}` });

const failed = async (what: string, res: Response) => {
  const body = await res.text();

  return new Error(`${what} failed: ${res.status} ${body.slice(0, 200)}`);
};

/** Where `ref` points on the remote, or null when it has no such ref (a new, empty repo). */
export const remoteRef = async (remote: GitRemote, ref: string) => {
  const res = await fetch(`${remote.url}/info/refs?service=git-receive-pack`, {
    headers: authHeaders(remote),
  });

  if (!res.ok) {
    throw await failed("Reading the Git remote's refs", res);
  }

  for (const line of readPktLines(new Uint8Array(await res.arrayBuffer()))) {
    const [head = ""] = line.split("\0");
    const [hash, name] = head.trim().split(" ");

    if (name === ref && hash !== undefined && /^[0-9a-f]{40}$/u.test(hash)) {
      return hash === ZERO_HASH ? null : hash;
    }
  }

  return null;
};

/**
 * Moves `ref` from `from` (null: create it) to `to` (null: delete it),
 * streaming `pack` (a packfile's chunks, released as they are sent) with the
 * objects the remote lacks; a delete sends no pack. Fails when the ref moved
 * meanwhile, as a push that is not a fast-forward does.
 */
export const pushPack = async (
  remote: GitRemote,
  {
    from,
    pack,
    ref,
    to,
  }: { from: string | null; pack: Uint8Array[]; ref: string; to: string | null },
) => {
  const capabilities = to === null ? "report-status delete-refs" : "report-status";

  const parts = [
    pktLine(`${from ?? ZERO_HASH} ${to ?? ZERO_HASH} ${ref}\0${capabilities} agent=vibedgames\n`),
    encoder.encode("0000"),
    ...pack.splice(0),
  ];

  const body = new ReadableStream<Uint8Array>({
    pull: (controller) => {
      const next = parts.shift();

      if (next === undefined) {
        controller.close();
      } else {
        controller.enqueue(next);
      }
    },
  });

  // WARNING: Node refuses a stream body without `duplex`; Workers' RequestInit type lacks it, so it rides on a variable.
  const init: RequestInit & { duplex: "half" } = {
    body,
    duplex: "half",
    headers: {
      ...authHeaders(remote),
      Accept: "application/x-git-receive-pack-result",
      "Content-Type": "application/x-git-receive-pack-request",
    },
    method: "POST",
  };

  const res = await fetch(`${remote.url}/git-receive-pack`, init);

  if (!res.ok) {
    throw await failed("Pushing to the Git remote", res);
  }

  const report = readPktLines(new Uint8Array(await res.arrayBuffer())).map((line) => line.trim());

  if (!report.includes("unpack ok")) {
    throw new Error(`The Git remote could not unpack the push: ${report.join("; ")}`);
  }

  if (!report.includes(`ok ${ref}`)) {
    throw new Error(`The Git remote refused the push: ${report.join("; ")}`);
  }
};
