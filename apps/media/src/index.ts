import { blenderSessionInput } from "@repo/contract/asset/recipe-schema";
import { z } from "zod";

export { BlenderScenes } from "./scenes.ts";

export { DecideProxy } from "./decide-proxy.ts";

export { SceneContainer } from "./scene-container.ts";

export { SceneJob } from "./scene-job.ts";

export { BlenderContainer, BrowserContainer, ToolsContainer } from "./recipe-container.ts";

export { BlenderJob, BlenderSession, BrowserJob, RecipeJob } from "./retired.ts";

const JOB = /^\/jobs\/(?<id>rcp_(?<kind>tools|blender|browser|scene)_[\w-]{8,64})(?:\/|$)/u;

const namespaceOf = (env: Env, kind: string | undefined) => {
  if (kind === "scene") {
    return env.SCENE_JOBS;
  }

  if (kind === "blender") {
    return env.BLENDER;
  }

  return kind === "browser" ? env.BROWSER : env.TOOLS;
};

/** Reached only over the web Worker's service binding: it has no route and no workers.dev URL. */
export default {
  fetch: async (request: Request, env: Env) => {
    if (new URL(request.url).pathname === "/scenes" && request.method === "POST") {
      const body = z
        .object({ userId: z.string().min(1), input: blenderSessionInput })
        .parse(await request.json());

      const answer = await env.SCENES.getByName(body.userId).manage(body.input);

      if (answer.ok && body.input.action === "delete" && body.input.session_id !== undefined) {
        await env.BLENDER_SESSIONS.getByName(body.input.session_id).end();
      }

      return answer;
    }

    const match = JOB.exec(new URL(request.url).pathname)?.groups;

    if (match?.id === undefined) {
      return Response.json({ error: "not found" }, { status: 404 });
    }

    return await namespaceOf(env, match.kind).getByName(match.id).fetch(request);
  },
} satisfies ExportedHandler<Env>;
