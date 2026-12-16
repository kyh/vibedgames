import { blenderSessionInput } from "@repo/contract/asset/recipe-schema";
import { z } from "zod";

export { BlenderScenes } from "./scenes.ts";

export { ContainerProxy } from "@cloudflare/containers";

export { BlenderJob } from "./blender-job.ts";

export { BrowserJob } from "./browser-job.ts";

export { RecipeJob } from "./job.ts";

const JOB = /^\/jobs\/(?<id>rcp_(?<image>tools|blender|browser)_[\w-]{8,64})(?:\/|$)/u;

const namespaceOf = (env: Env, image: string | undefined) => {
  if (image === "blender") {
    return env.BLENDER;
  }

  return image === "browser" ? env.BROWSER : env.TOOLS;
};

/** Reached only over the web Worker's service binding: it has no route and no workers.dev URL. */
export default {
  fetch: async (request: Request, env: Env) => {
    if (new URL(request.url).pathname === "/scenes" && request.method === "POST") {
      const body = z
        .object({ userId: z.string().min(1), input: blenderSessionInput })
        .parse(await request.json());

      return await env.SCENES.getByName(body.userId).manage(body.input);
    }

    const match = JOB.exec(new URL(request.url).pathname)?.groups;

    if (match?.id === undefined) {
      return Response.json({ error: "not found" }, { status: 404 });
    }

    return await namespaceOf(env, match.image).getByName(match.id).fetch(request);
  },
} satisfies ExportedHandler<Env>;
