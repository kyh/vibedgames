import type { OutboundHandlerContext } from "@cloudflare/containers";
import { CLOUD_DECIDE_URL } from "@repo/contract/asset/recipe-schema";
import { z } from "zod";

import { RecipeJob } from "./job.ts";

const decideRoute = z.object({ token: z.string().min(1), url: z.url() });

const CLOUD_DECIDE = new URL(CLOUD_DECIDE_URL);

const FORWARDED = [
  "access-control-request-headers",
  "access-control-request-method",
  "content-type",
  "origin",
];

// WARNING: the playtest token is added here, outside the container; never hand it to the job's params, where the game's page could read it.
const forwardDecision = async (request: Request, _env: Env, ctx: OutboundHandlerContext) => {
  const { token, url } = decideRoute.parse(ctx.params);
  const asked = new URL(request.url);

  if (asked.pathname !== CLOUD_DECIDE.pathname || !["OPTIONS", "POST"].includes(request.method)) {
    return new Response("Not found", { status: 404 });
  }

  const headers = new Headers({ authorization: `Bearer ${token}` });

  for (const name of FORWARDED) {
    const value = request.headers.get(name);

    if (value !== null) {
      headers.set(name, value);
    }
  }

  return await fetch(url, {
    body: request.method === "POST" ? request.body : null,
    headers,
    method: request.method,
  });
};

/**
 * A recipe job on the browser image; it binds that container, and is the one image whose page
 * may reach out: a hosted playtest's decisions, sent to CLOUD_DECIDE_URL, go on to the decide API.
 */
export class BrowserJob extends RecipeJob {}

BrowserJob.outboundHandlers = { decide: forwardDecision };
