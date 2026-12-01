export { BlenderJob } from "./blender-job";

export { BrowserJob } from "./browser-job";

export { RecipeJob } from "./job";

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
    const match = JOB.exec(new URL(request.url).pathname)?.groups;

    if (match?.id === undefined) {
      return Response.json({ error: "not found" }, { status: 404 });
    }

    return await namespaceOf(env, match.image).getByName(match.id).fetch(request);
  },
} satisfies ExportedHandler<Env>;
