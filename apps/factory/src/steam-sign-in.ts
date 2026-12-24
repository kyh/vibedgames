import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

import { bestEffort } from "./best-effort.ts";
import { findSteamAccount } from "./steam-account.ts";
import { STEAM, steamFetch } from "./steam-web.ts";

const OPENID = "http://specs.openid.net/auth/2.0";
const CLAIMED_ID = /^https:\/\/steamcommunity\.com\/openid\/id\/(?<steamId>\d{17})$/u;
const SIGN_IN_TIMEOUT_MS = 5 * 60_000;

const steamLogin = (community: string, origin: string, returnTo: string) => {
  const query = new URLSearchParams({
    "openid.claimed_id": `${OPENID}/identifier_select`,
    "openid.identity": `${OPENID}/identifier_select`,
    "openid.mode": "checkid_setup",
    "openid.ns": OPENID,
    "openid.realm": origin,
    "openid.return_to": returnTo,
  });

  return `${community}/openid/login?${query.toString()}`;
};

const verifiedSteamId = async (community: string, answer: URLSearchParams, returnTo: string) => {
  if (answer.get("openid.mode") !== "id_res") {
    throw new Error("Steam sign-in was cancelled.");
  }

  const steamId = CLAIMED_ID.exec(answer.get("openid.claimed_id") ?? "")?.groups?.steamId;
  const signed = (answer.get("openid.signed") ?? "").split(",");

  if (
    steamId === undefined ||
    answer.get("openid.return_to") !== returnTo ||
    !signed.includes("claimed_id") ||
    !signed.includes("return_to")
  ) {
    throw new Error("Steam's sign-in answer was not for this request. Try again.");
  }

  const check = new URLSearchParams(answer.toString());

  check.set("openid.mode", "check_authentication");

  const response = await steamFetch(`${community}/openid/login`, {
    body: check.toString(),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    method: "POST",
  });

  if (!/^is_valid:true$/mu.test(await response.text())) {
    throw new Error("Steam did not confirm the sign-in. Try again.");
  }

  return steamId;
};

const page = (message: string) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>Vibedgames Factory</title><body style="background:#101418;color:#f0f3ef;font:20px/1.5 system-ui;padding:15vh 8vw"><p>${message}</p></body></html>`;

const send = (res: ServerResponse, status: number, message: string) => {
  res.writeHead(status, { connection: "close", "content-type": "text/html; charset=utf-8" });
  res.end(page(message));
};

const portOf = (server: Server) => {
  const address = server.address();

  return address instanceof Object ? address.port : 0;
};

const browserCommand = (url: string) => {
  switch (process.platform) {
    case "darwin": {
      return { args: [url], command: "open" };
    }

    case "win32": {
      return { args: ["url.dll,FileProtocolHandler", url], command: "rundll32" };
    }

    default: {
      return { args: [url], command: "xdg-open" };
    }
  }
};

/** Opens `url` in the operator's browser. It never throws: `url` is shown to them too. */
export const openBrowser = (url: string) => {
  const { args, command } = browserCommand(url);

  bestEffort(() => {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });

    child.on("error", () => {
      child.unref();
    });
    child.unref();
  });
};

/**
 * Signs in with Steam's OpenID page and returns the profile it proves. `onLink` gets a short
 * local address that leads to that page. Steam answers to the same address, and the password
 * never reaches this process.
 */
export const signInWithSteam = async (
  onLink: (url: string) => void,
  { hosts = STEAM, timeoutMs = SIGN_IN_TIMEOUT_MS } = {},
) => {
  const secret = randomUUID();

  const { promise, reject, resolve } = Promise.withResolvers<string>();
  const server = createServer();

  const timer = setTimeout(() => {
    server.close();
    reject(new Error("The Steam sign-in timed out. Try again."));
  }, timeoutMs);

  const settle = (finish: () => void) => {
    clearTimeout(timer);
    server.close();
    finish();
  };

  const receive = async (answer: URLSearchParams, returnTo: string, res: ServerResponse) => {
    try {
      const verified = await verifiedSteamId(hosts.community, answer, returnTo);

      send(res, 200, "Steam is connected. You can close this tab and go back to the factory.");
      settle(() => {
        resolve(verified);
      });
    } catch (error) {
      send(res, 400, "Steam is not connected. Go back to the factory to try again.");
      settle(() => {
        reject(error instanceof Error ? error : new Error(String(error)));
      });
    }
  };

  server.on("request", (req: IncomingMessage, res: ServerResponse) => {
    const origin = `http://127.0.0.1:${portOf(server)}`;
    const url = new URL(req.url ?? "/", origin);
    const returnTo = `${origin}/steam?state=${secret}`;

    if (url.pathname === "/") {
      res.writeHead(302, {
        connection: "close",
        location: steamLogin(hosts.community, origin, returnTo),
      });
      res.end();
    } else if (url.pathname === "/steam" && url.searchParams.get("state") === secret) {
      void receive(url.searchParams, returnTo, res);
    } else {
      send(res, 404, "Nothing here.");
    }
  });
  server.on("error", (error) => {
    settle(() => {
      reject(error);
    });
  });
  server.listen(0, "127.0.0.1", () => {
    onLink(`http://127.0.0.1:${portOf(server)}`);
  });

  return await findSteamAccount(await promise, hosts);
};
