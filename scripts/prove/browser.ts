import { chromium } from "playwright-core";
import type { BrowserContext } from "playwright-core";

import { proveChromium } from "../env.ts";

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

/** The origin of a target on this machine; throws for any other, since flows create accounts and games. */
export const loopbackOrigin = (target: string) => {
  const { hostname, origin } = new URL(target);

  if (!LOOPBACK.includes(hostname)) {
    throw new Error(`pnpm prove only drives an app on this machine, never ${origin}`);
  }

  return origin;
};

const originOf = (url: string) => new URL(url).origin.replace(/^ws/u, "http");

/** A Chromium that resolves no name but this machine's, whatever a page asks for. */
export const launchBrowser = async () => {
  const executablePath = proveChromium();

  return await chromium.launch({
    args: [
      `--host-resolver-rules=MAP * ~NOTFOUND, ${LOOPBACK.map((host) => `EXCLUDE ${host}`).join(", ")}`,
      "--no-proxy-server",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
    handleSIGHUP: false,
    handleSIGINT: false,
    handleSIGTERM: false,
    ...(executablePath !== undefined && { executablePath }),
  });
};

/**
 * Lets a context reach `origin` alone, so no flow loads a hosted game, joins a
 * live party room or reports to anyone; answers what it turned away.
 */
export const confineTo = async (context: BrowserContext, origin: string) => {
  const blocked = new Set<string>();

  await context.route(
    (url) => url.origin !== origin,
    async (route) => {
      blocked.add(originOf(route.request().url()));
      await route.abort("blockedbyclient");
    },
  );

  await context.routeWebSocket(
    (url) => originOf(url.href) !== origin,
    async (socket) => {
      blocked.add(originOf(socket.url()));
      await socket.close();
    },
  );

  return blocked;
};
