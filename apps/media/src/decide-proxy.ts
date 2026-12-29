import { WorkerEntrypoint } from "cloudflare:workers";
import { CLOUD_DECIDE_URL } from "@repo/contract/asset/recipe-schema";

import type { StartBody } from "./job-book.ts";

const CLOUD_DECIDE = new URL(CLOUD_DECIDE_URL);

const FORWARDED = [
  "access-control-request-headers",
  "access-control-request-method",
  "content-type",
  "origin",
];

/**
 * Where a hosted playtest's decisions go: the container's requests to CLOUD_DECIDE_URL's host are
 * intercepted and land here, and go on to the decide API. It is the one host a container reaches.
 */
export class DecideProxy extends WorkerEntrypoint<Env, NonNullable<StartBody["decide"]>> {
  override async fetch(request: Request) {
    // WARNING: the playtest token is added here, outside the container; never hand it to the job's params, where the game's page could read it.
    const { token, url } = this.ctx.props;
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
  }
}
