import { runInOrder } from "@repo/contract/run-in-order";
import { z } from "zod";
import { JobFailureError } from "./job-failure.ts";

export const fetchAsset = async (
  id: string,
  type: string,
  put: (name: string, body: ReadableStream<unknown>) => Promise<string>,
) => {
  const headers = { "User-Agent": "Vibedgames/1.0 (https://www.vibedgames.com)" };

  const response = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(id)}`, {
    headers,
    redirect: "manual",
  });

  if (!response.ok) {
    throw new JobFailureError("Poly Haven asset unavailable.");
  }

  const files = z.record(z.string(), z.unknown()).parse(await response.json());

  const { group, format } = type === "models" ? { group: "gltf", format: "gltf" } : imageType(type);

  const file = z.object({
    url: z.url(),
    include: z.record(z.string(), z.object({ url: z.url() })).optional(),
  });

  const variant = z.object({ "1k": z.record(z.string(), file) }).safeParse(files[group]);
  const selected = variant.success ? variant.data["1k"][format] : undefined;

  if (!selected) {
    throw new JobFailureError("No 1k variant for this asset. Try another id.");
  }

  const main = await download(selected.url, headers);

  if (!main.body) {
    throw new JobFailureError("Empty asset.");
  }

  if (type !== "models") {
    return await put(`source.${format}`, main.body);
  }

  const part = z.looseObject({ uri: z.string().optional() });

  const gltf = z
    .looseObject({ buffers: z.array(part).max(8), images: z.array(part).max(24).default([]) })
    .parse(await main.json());

  await runInOrder([...gltf.buffers, ...gltf.images], async (item, index) => {
    if (item.uri === undefined || item.uri.startsWith("data:")) {
      return;
    }

    const entry = selected.include?.[item.uri];

    if (!entry) {
      throw new JobFailureError("Missing glTF dependency.");
    }

    const dependency = await download(entry.url, headers);

    if (!dependency.body) {
      throw new JobFailureError("Empty glTF dependency.");
    }

    const ext = z.enum(["bin", "jpg", "jpeg", "png", "webp"]).parse(item.uri.split(".").at(-1));
    item.uri = await put(`part-${index}.${ext}`, dependency.body);
  });

  return await put("source.gltf", new Blob([JSON.stringify(gltf)]).stream());
};

const imageType = (type: string) =>
  type === "hdris" ? { group: "hdri", format: "hdr" } : { group: "Diffuse", format: "jpg" };

const download = async (url: string, headers: Record<string, string>) => {
  if (new URL(url).origin !== "https://dl.polyhaven.org") {
    throw new JobFailureError("Unexpected asset host.");
  }

  const res = await fetch(url, { headers, redirect: "manual" });

  if (!res.ok || !res.body) {
    throw new JobFailureError("Poly Haven download failed.");
  }

  return res;
};
