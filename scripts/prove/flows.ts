import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { CLI_OAUTH_CLIENT_ID, CLI_OAUTH_SCOPES } from "@repo/contract/cli";
import type { Locator, Page } from "playwright-core";
import { z } from "zod";

import type { apiClient } from "../app-session.ts";
import { mintSignInCode } from "../app-session.ts";
import { inheritedEnv, sendsRealEmail } from "../env.ts";
import { deleteAccount, runOnLocalD1 } from "./cleanup.ts";
import type { Defer } from "./cleanup.ts";

/** What every flow gets: a page on its surface, the run's stamp, and a way to put back what it makes. */
interface FlowContext {
  readonly baseUrl: string;
  readonly defer: Defer;
  readonly page: Page;
  readonly stamp: string;
}

/** The run's own throwaway account, which its page is signed in as. */
interface Account {
  readonly api: ReturnType<typeof apiClient>;
  readonly email: string;
}

interface FlowBase {
  readonly files: readonly string[];
  readonly route: string;
  readonly summary: string;
}

/** One feature an agent can reach directly, and the words on screen that prove it worked. */
export type Flow = FlowBase &
  (
    | {
        readonly run: (context: FlowContext & Account) => Promise<readonly string[]>;
        readonly surface: "web signed in";
      }
    | {
        readonly run: (context: FlowContext) => Promise<readonly string[]>;
        readonly surface: "web signed out";
      }
    | {
        /** The folder under `games/` whose dev server the flow starts. */
        readonly game: string;
        readonly run: (context: FlowContext) => Promise<readonly string[]>;
        readonly surface: "game";
      }
  );

const SEEN_WITHIN_MS = 30_000;

const see = async (page: Page, text: string | RegExp) => {
  const found = page.getByText(text).first();

  await found.waitFor({ timeout: SEEN_WITHIN_MS });

  const words = await found.textContent();

  return words?.trim() ?? "";
};

const open = async (page: Page, url: string) => {
  await page.goto(url, { waitUntil: "load" });
};

// WARNING: text typed before React hydrates a field is lost.
const ready = async (page: Page, control: Locator) => {
  await page.waitForFunction(
    (element) => element !== null && Object.keys(element).some((key) => key.startsWith("__react")),
    await control.elementHandle(),
  );

  return control;
};

const deviceRequest = z.object({ device_code: z.string(), user_code: z.string() });

const tokenGrant = z.object({ access_token: z.string() });

const postForm = async (url: string, body: Readonly<Record<string, string>>) => {
  const response = await fetch(url, {
    body: new URLSearchParams(body),
    method: "POST",
    signal: AbortSignal.timeout(SEEN_WITHIN_MS),
  });

  if (!response.ok) {
    throw new Error(`${url} answered HTTP ${response.status}: ${await response.text()}`);
  }

  const answer: unknown = await response.json();

  return answer;
};

const CLI = path.resolve(import.meta.dirname, "../../apps/cli/src/index.ts");

const whoami = async (baseUrl: string, token: string) => {
  const configHome = await mkdtemp(path.join(tmpdir(), "vg-prove-"));

  try {
    return execFileSync(process.execPath, [CLI, "whoami"], {
      encoding: "utf-8",
      env: {
        ...inheritedEnv(),
        VG_API_URL: baseUrl,
        VG_NO_AUTO_UPDATE: "1",
        VG_TOKEN: token,
        XDG_CONFIG_HOME: configHome,
      },
      timeout: SEEN_WITHIN_MS,
    }).trim();
  } finally {
    await rm(configHome, { force: true, recursive: true });
  }
};

/** Every flow `pnpm prove` can drive, by name. `pnpm prove --list` prints this map. */
export const FLOWS = {
  "api-key": {
    files: [
      "apps/web/src/components/settings/api-key-settings.tsx",
      "packages/service/src/identity/api-key.ts",
    ],
    route: "/settings",
    run: async ({ baseUrl, page, stamp }) => {
      const name = `prove-${stamp}`;

      await open(page, `${baseUrl}/settings`);
      await see(page, "No keys yet.");

      const keyName = await ready(page, page.getByRole("textbox", { name: "Key name" }));

      await keyName.fill(name);
      await page.getByRole("button", { name: "Create key" }).click();

      const created = await see(page, "Copy your key now");
      const listed = await see(page, name);

      await page
        .getByRole("listitem")
        .filter({ hasText: name })
        .getByRole("button", { name: "Revoke" })
        .click();

      return [created, listed, await see(page, "Key revoked"), await see(page, "No keys yet.")];
    },
    summary: "Create an API key, see it once in full, then revoke it",
    surface: "web signed in",
  },
  "delete-game": {
    files: ["apps/web/src/routes/_account/home.tsx", "packages/service/src/games"],
    route: "/home",
    run: async ({ api, baseUrl, defer, page, stamp }) => {
      const name = `Proved ${stamp}`;
      const slug = `prove-${stamp}`;

      defer(`delete the game ${slug}`, async () => {
        const { games } = await api.games.list();

        if (games.some((game) => game.slug === slug)) {
          await api.games.delete({ slug });
        }
      });

      await api.games.deploy({
        files: [{ content: "<!doctype html><title>Proved</title>", path: "index.html" }],
        name,
        publish: true,
        slug,
      });

      await open(page, `${baseUrl}/home`);

      const listed = await see(page, `${slug}.vibedgames.com`);

      const deleting = await ready(page, page.getByRole("button", { name: `Delete ${name}` }));

      await deleting.click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();

      return [listed, await see(page, "Game deleted"), await see(page, "No games yet")];
    },
    summary: "Find a deployed game on My games, then delete it after confirming",
    surface: "web signed in",
  },
  "device-login": {
    files: [
      "apps/web/src/routes/device.tsx",
      "apps/web/src/components/oauth/device-approval.tsx",
      "apps/cli/src/lib/oauth.ts",
      "apps/cli/src/commands/whoami.ts",
    ],
    route: "/device?user_code=<code>",
    run: async ({ baseUrl, defer, email, page }) => {
      const asked = deviceRequest.parse(
        await postForm(`${baseUrl}/api/auth/device/code`, {
          client_id: CLI_OAUTH_CLIENT_ID,
          resource: `${baseUrl}/api`,
          scope: CLI_OAUTH_SCOPES.join(" "),
        }),
      );

      defer("delete the device code", async () => {
        await runOnLocalD1([
          { params: [asked.device_code], sql: "DELETE FROM device_code WHERE device_code = ?" },
        ]);
      });

      await open(page, `${baseUrl}/device?user_code=${asked.user_code}`);
      await see(page, asked.user_code);

      const approve = await ready(page, page.getByRole("button", { name: "Approve" }));

      await approve.click();

      const connected = await see(page, "Device connected");

      const { access_token: token } = tokenGrant.parse(
        await postForm(`${baseUrl}/api/auth/oauth2/token`, {
          client_id: CLI_OAUTH_CLIENT_ID,
          device_code: asked.device_code,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        }),
      );

      const answer = await whoami(baseUrl, token);

      if (!answer.includes(email)) {
        throw new Error(`vg whoami answered ${answer}, not ${email}`);
      }

      await open(page, `${baseUrl}/settings`);

      const listed = page.getByRole("listitem").filter({ hasText: "vg CLI" });

      await listed.getByRole("button", { name: "Disconnect" }).scrollIntoViewIfNeeded();

      return [connected, `vg whoami: ${answer}`, "Connected apps: vg CLI"];
    },
    summary:
      "Approve a vg login code on the site, then let vg name the account and Settings list the app",
    surface: "web signed in",
  },
  discover: {
    files: [
      "apps/web/src/routes/_site/discover.tsx",
      "apps/web/src/components/discover/search-dock.tsx",
      "packages/contract/src/games/featured-games.ts",
    ],
    route: "/discover",
    run: async ({ baseUrl, page, stamp }) => {
      await open(page, `${baseUrl}/discover`);

      const search = await ready(page, page.getByRole("searchbox", { name: "Search games" }));

      await search.fill(`nothing-${stamp}`);
      const none = await see(page, "No games match");
      await page.getByRole("button", { name: "Show all games" }).click();
      await page.getByRole("link", { name: "Starfall" }).waitFor();
      await search.fill("pong");
      await page.getByRole("link", { name: "Starfall" }).waitFor({ state: "detached" });
      await page.getByRole("link", { name: "Pong" }).waitFor();

      return [none, `Pong, of ${await see(page, "1 game")}`];
    },
    summary: "Search the gallery for nothing, clear it, then find one game by name",
    surface: "web signed out",
  },
  "sign-up": {
    files: [
      "apps/web/src/components/auth/auth-form.tsx",
      "packages/ui/src/components/otp-input.tsx",
      "packages/service/src/identity/auth.ts",
    ],
    route: "/auth/login",
    run: async ({ baseUrl, defer, page, stamp }) => {
      if (sendsRealEmail()) {
        throw new Error("RESEND_API_KEY is set, so this would send an email: blank it first");
      }

      const email = `prove-signup-${stamp}@vibedgames.test`;

      defer(`delete ${email}`, async () => {
        await deleteAccount(email);
      });

      await open(page, `${baseUrl}/auth/login`);

      const address = await ready(page, page.getByRole("textbox", { name: "Email" }));

      await address.fill(email);
      await page.getByRole("button", { name: "Continue with email" }).click();

      const sent = await see(page, "We sent a");

      await page.locator("[data-test='code-input']").fill(mintSignInCode(email));
      await page.waitForURL(/\/home$/u, { timeout: SEEN_WITHIN_MS });

      const landed = await see(page, "No games yet");

      await page.getByText("Last Updated").waitFor({ state: "detached" });
      await page.getByRole("button", { name: "Account menu" }).click();

      return [sent, landed, await see(page, email)];
    },
    summary: "Sign up a new address with an emailed code and land on an empty My games",
    surface: "web signed out",
  },
  tetris: {
    files: ["games/tetris/src/scenes/game-scene.ts", "games/tetris/src/game"],
    game: "tetris",
    route: "/?test=1",
    run: async ({ baseUrl, page }) => {
      await open(page, `${baseUrl}/?test=1`);
      await see(page, "TETRIS");
      await page.keyboard.press("Enter");
      await see(page, "SCORE 0");
      await page.keyboard.press("Space");

      return [await see(page, /^SCORE [1-9]\d*$/u)];
    },
    summary: "Start a run of the bundled Tetris and score by dropping a slab",
    surface: "game",
  },
} satisfies Record<string, Flow>;

export type FlowName = keyof typeof FLOWS;
