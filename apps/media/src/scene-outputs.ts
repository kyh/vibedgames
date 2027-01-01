import { MAX_PREVIEW_PICTURES } from "@repo/contract/asset/recipe-schema";

import { JobFailureError } from "./job-failure.ts";

const OUTPUT_NAME = /^[a-z0-9_-]+\.(?:png|mp4|glb|fbx|obj|mtl|usd|blend)$/u;

/** Refuses files a scene call must not hand on: too many, oddly named, or the scene's own snapshot. */
export const checkOutputs = (outputs: readonly { name: string }[]) => {
  if (outputs.length > MAX_PREVIEW_PICTURES) {
    throw new JobFailureError(
      `Blender wrote ${outputs.length} files; a call can return ${MAX_PREVIEW_PICTURES}.`,
    );
  }

  const odd = outputs.find((f) => !OUTPUT_NAME.test(f.name) || f.name === "session.blend");

  if (odd !== undefined) {
    throw new JobFailureError(`Blender wrote a file this call can't return: ${odd.name}`);
  }
};
