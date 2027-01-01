import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { CLI_OAUTH_CLIENT_ID, CLI_OAUTH_SCOPES } from "@repo/contract/cli";
import type { Page } from "playwright-core";
import { z } from "zod";

import { describeResponse, mintSignInCode, SEEDED_EMAIL } from "../app-session.ts";
import { ARTIFACTS_FAKE_PORT, SEEDED_SOURCE_FILES, startArtifactsFake } from "./artifacts-fake.ts";

interface FlowContext {
  readonly page: Page;
  readonly baseUrl: string;
  readonly stamp: string;
}

/** One feature an agent can reach directly, and the words on screen that show it worked. */
export interface Flow {
  readonly summary: string;
  readonly route: string;
  readonly files: readonly string[];
  readonly signsInItself: boolean;
  readonly run: (context: FlowContext) => Promise<readonly string[]>;
}

const SEEN_WITHIN_MS = 15_000;

const see = async (page: Page, text: string) => {
  await page.getByText(text, { exact: false }).first().waitFor({ timeout: SEEN_WITHIN_MS });

  return text;
};

const deviceCodeSchema = z.object({ user_code: z.string() });

const askDeviceCode = async (baseUrl: string) => {
  const response = await fetch(`${baseUrl}/api/auth/device/code`, {
    body: new URLSearchParams({
      client_id: CLI_OAUTH_CLIENT_ID,
      resource: `${baseUrl}/api`,
      scope: CLI_OAUTH_SCOPES.join(" "),
    }),
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`no device code: ${await describeResponse(response)}`);
  }

  return deviceCodeSchema.parse(await response.json()).user_code;
};

const REDIRECT_URI = "http://127.0.0.1:9/callback";

const registeredSchema = z.object({ client_id: z.string() });

const authorizationFor = async (baseUrl: string, clientName: string) => {
  const response = await fetch(`${baseUrl}/api/auth/oauth2/register`, {
    body: JSON.stringify({
      client_name: clientName,
      redirect_uris: [REDIRECT_URI],
      token_endpoint_auth_method: "none",
    }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`no OAuth client: ${await describeResponse(response)}`);
  }

  const query = new URLSearchParams({
    client_id: registeredSchema.parse(await response.json()).client_id,
    code_challenge: createHash("sha256")
      .update(randomBytes(32).toString("base64url"))
      .digest("base64url"),
    code_challenge_method: "S256",
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    state: "e2e",
  });

  return `${baseUrl}/api/auth/oauth2/authorize?${query.toString()}`;
};

const wrongCodeFor = (code: string) => (code === "000000" ? "111111" : "000000");

const SETTINGS = "apps/web/src/components/settings";

const checkPoster = async (page: Page, width: number, height: number) => {
  await page.setViewportSize({ height, width });
  const file = width > height ? "paper-rush.webp" : "paper-rush-portrait.webp";
  await page.waitForFunction(
    (name) => {
      const image = document.querySelector("picture img");
      const rail = document.querySelector('a[aria-label="Vibedgames"]')?.parentElement;

      const dock = document
        .querySelector('input[aria-label="Game URL"]')
        ?.closest('[data-slot="input-group"]');

      if (!(image instanceof HTMLImageElement && rail && dock)) {
        return false;
      }

      const box = image.getBoundingClientRect();
      const nav = rail.getBoundingClientRect();

      return (
        image.currentSrc.endsWith(name) &&
        image.complete &&
        image.naturalWidth > 0 &&
        getComputedStyle(image).objectFit === "contain" &&
        box.width > 0 &&
        box.height > 0 &&
        (box.top >= nav.bottom || box.left >= nav.right) &&
        box.bottom <= dock.getBoundingClientRect().top &&
        box.right <= window.innerWidth
      );
    },
    file,
    { timeout: SEEN_WITHIN_MS },
  );

  return `${width}×${height} — ${file} fits between the controls`;
};

const ADMIN_EMAIL = "admin@vibedgames.com";

const SPARK = "e2e-spark";

const packSpark = (name: string) => {
  const library = mkdtempSync(path.join(tmpdir(), "e2e-spark-"));
  const folder = path.join(library, SPARK);
  const archive = path.join(library, "spark.tgz");
  const fixtures = path.join(import.meta.dirname, "fixtures");

  try {
    mkdirSync(folder);
    copyFileSync(path.join(fixtures, "spark.mp4"), path.join(folder, "preview.mp4"));
    copyFileSync(path.join(fixtures, "spark.jpg"), path.join(folder, "sheet.jpg"));
    writeFileSync(path.join(folder, `${SPARK}.ts`), "export const spark = 1;");
    writeFileSync(
      path.join(folder, "prefab.json"),
      JSON.stringify({
        controls: [],
        cost: { draw_calls: 1, particles: 0 },
        credit: null,
        description: "A spark for the end-to-end flow.",
        duration_ms: 2000,
        engine: "phaser",
        id: SPARK,
        name,
        notes: [],
        tags: ["impact"],
        timings: [{ at_ms: 1000, what: "It lands" }],
        usage: "spark()",
      }),
    );
    execFileSync("tar", ["-czf", archive, "-C", library, SPARK]);

    return readFileSync(archive);
  } finally {
    rmSync(library, { recursive: true });
  }
};

const signInAsAdmin = async (page: Page, baseUrl: string) => {
  const signedIn = await page.request.post(`${baseUrl}/api/auth/sign-in/email-otp`, {
    data: { email: ADMIN_EMAIL, otp: mintSignInCode(ADMIN_EMAIL) },
    headers: { origin: baseUrl },
  });

  if (!signedIn.ok()) {
    throw new Error(`no admin session: HTTP ${signedIn.status()}`);
  }
};

/** Every flow `pnpm e2e` can drive, by name. `pnpm e2e --list` prints this map. */
export const FLOWS = {
  "api-key": {
    files: [`${SETTINGS}/api-key-settings.tsx`, "apps/web/src/components/account/form-dialog.tsx"],
    route: "/settings/api-keys",
    run: async ({ page, stamp }) => {
      const name = `e2e-${stamp}`;
      await page.getByRole("button", { name: "Create key" }).click();
      const form = page.getByRole("dialog");
      await form.getByRole("textbox", { name: "Key name" }).fill(name);
      await form.getByRole("button", { name: "Create key" }).click();
      await see(page, "Copy your key now");
      await page.keyboard.press("Escape");
      const row = page.getByRole("listitem").filter({ hasText: name });
      await row.waitFor({ timeout: SEEN_WITHIN_MS });
      await row.getByRole("button", { name: "Revoke" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Revoke" }).click();
      await row.waitFor({ state: "detached", timeout: SEEN_WITHIN_MS });

      return [name, `${name} gone after Revoke`];
    },
    signsInItself: false,
    summary: "Create an API key, see it listed, then revoke it",
  },
  "connect-app": {
    files: [
      "apps/web/src/routes/oauth/consent.tsx",
      "apps/web/src/components/oauth/oauth-consent.tsx",
      "apps/web/src/components/oauth/answer-buttons.tsx",
      "apps/web/src/lib/use-answer.ts",
      `${SETTINGS}/connected-apps-settings.tsx`,
    ],
    route: "/settings",
    run: async ({ baseUrl, page, stamp }) => {
      const name = `E2E ${stamp}`;

      await page.route(`${REDIRECT_URI}**`, async (route) => {
        await route.fulfill({ body: "<p>The app has its code.</p>", contentType: "text/html" });
      });
      await page.goto(await authorizationFor(baseUrl, name), { waitUntil: "networkidle" });
      const asked = await see(page, `Connect ${name} to Vibedgames`);
      await page.getByRole("button", { name: "Allow" }).click();
      const answered = await see(page, "The app has its code.");

      if (!new URL(page.url()).searchParams.has("code")) {
        throw new Error(`the app got no code: ${page.url()}`);
      }

      await page.goto(`${baseUrl}/settings/apps`, { waitUntil: "networkidle" });
      const row = page.getByRole("listitem").filter({ hasText: name });
      await row.getByRole("button", { name: "Disconnect" }).click({ timeout: SEEN_WITHIN_MS });
      await row.waitFor({ state: "detached", timeout: SEEN_WITHIN_MS });

      return [asked, answered, `${name} gone after Disconnect`];
    },
    signsInItself: false,
    summary: "Allow an app on the consent screen, then disconnect it in settings",
  },
  "connect-refused": {
    files: [
      "apps/web/src/routes/auth/error.tsx",
      "apps/web/src/components/auth/auth-error.ts",
      "apps/web/src/components/oauth/connect-failed.tsx",
      "packages/service/src/identity/auth.ts",
    ],
    route: "/auth/login",
    run: async ({ baseUrl, page }) => {
      const query = new URLSearchParams({
        client_id: "nobody",
        redirect_uri: REDIRECT_URI,
        response_type: "code",
      });

      await page.goto(`${baseUrl}/api/auth/oauth2/authorize?${query.toString()}`);

      return [await see(page, "Couldn’t connect the app"), await see(page, "invalid_client")];
    },
    signsInItself: true,
    summary: "Send an app nobody registered to connect, and land on our error page",
  },
  "device-approve": {
    files: [
      "apps/web/src/routes/device.tsx",
      "apps/web/src/components/oauth/device-approval.tsx",
      "apps/web/src/components/oauth/answer-buttons.tsx",
      "apps/web/src/lib/use-answer.ts",
    ],
    route: "/device",
    run: async ({ baseUrl, page }) => {
      const code = await askDeviceCode(baseUrl);
      await page.getByRole("textbox", { name: "Device code" }).fill(code);
      await page.getByRole("button", { name: "Continue" }).click();
      const shown = await see(page, code);
      await page.getByRole("button", { name: "Approve" }).click();

      return [shown, await see(page, "Device connected")];
    },
    signsInItself: false,
    summary: "Approve the code `vg login` prints",
  },
  "discover-categories": {
    files: [
      "apps/web/src/routes/_site/discover.tsx",
      "apps/web/src/components/dock/search-face.tsx",
      "packages/contract/src/games/featured-games.ts",
    ],
    route: "/discover",
    run: async ({ page }) => {
      const turboTackle = page.getByRole("link", { name: "Turbo Tackle, Sports" });

      await page.getByRole("button", { exact: true, name: "Driving" }).click();
      await page.waitForURL((url) => url.searchParams.get("category") === "driving");
      await page
        .getByRole("link", { name: /^Pong/u })
        .waitFor({ state: "detached", timeout: SEEN_WITHIN_MS });
      await turboTackle.waitFor({ timeout: SEEN_WITHIN_MS });

      await page.getByRole("button", { exact: true, name: "Sports" }).click();
      await page.waitForURL((url) => url.searchParams.get("category") === "sports");
      await page
        .getByRole("link", { name: /^Pong/u })
        .waitFor({ state: "visible", timeout: SEEN_WITHIN_MS });
      await turboTackle.waitFor({ timeout: SEEN_WITHIN_MS });

      return ["Turbo Tackle under Driving and Sports", "Sports on its cartridge"];
    },
    signsInItself: true,
    summary: "Filter Discover by two categories that share a game",
  },
  discover: {
    files: [
      "apps/web/src/routes/_site/discover.tsx",
      "apps/web/src/components/discover/cartridge-shelf.tsx",
      "apps/web/src/components/cartridge/cartridge.tsx",
      "apps/web/src/components/dock/search-face.tsx",
      "packages/contract/src/games/featured-games.ts",
    ],
    route: "/discover",
    run: async ({ page }) => {
      await page.getByLabel("Search games").fill("paper rush");
      await page.waitForURL((url) => url.searchParams.get("q") === "paper rush");
      const card = page.getByRole("link", { name: "Paper Rush" });
      await card.locator('img[src="/covers/labels/paper-rush.webp"]').evaluate(async (image) => {
        if (!(image instanceof HTMLImageElement)) {
          throw new TypeError("Missing Paper Rush cover");
        }

        await image.decode();
      });
      await card.hover();
      await page.waitForFunction(
        () => {
          const clip = document.querySelector(
            'video[src^="https://paper-rush.vibedgames.com/__vg/cover/"]',
          );

          return clip instanceof HTMLVideoElement && !clip.paused && clip.currentTime > 0;
        },
        undefined,
        { timeout: SEEN_WITHIN_MS },
      );

      return ["Paper Rush", "Cover loaded and trailer playing on hover"];
    },
    signsInItself: true,
    summary: "Search Discover for Paper Rush and play the trailer on its cartridge",
  },
  "game-cover": {
    files: [
      "apps/web/src/components/canvas/game-canvas.tsx",
      "apps/web/src/components/game/data.ts",
      "apps/web/src/components/discover/cartridge-shelf.tsx",
      "apps/web/src/styles/globals.css",
    ],
    route: "/discover?q=paper+rush",
    run: async ({ page }) => {
      await page.route("https://paper-rush.vibedgames.com/**", async (route) => {
        await route.fulfill({ body: "<!doctype html>", contentType: "text/html" });
      });
      await page.setViewportSize({ height: 844, width: 390 });
      await page.getByRole("link", { name: "Paper Rush" }).click();
      await page.locator('iframe[title="Game"]').waitFor();

      return [
        await checkPoster(page, 390, 844),
        await checkPoster(page, 844, 390),
        await checkPoster(page, 1366, 768),
        await checkPoster(page, 320, 568),
      ];
    },
    signsInItself: true,
    summary: "Open Paper Rush from Discover and check its loading poster across screen sizes",
  },
  "insert-cartridge": {
    files: [
      "apps/web/src/components/canvas/game-stage.tsx",
      "apps/web/src/components/dock/site-dock.tsx",
      "apps/web/src/components/dock/cartridge-bay.tsx",
      "apps/web/src/components/dock/cartridge-trip.ts",
      "apps/web/src/components/dock/dock-provider.tsx",
      "apps/web/src/components/dock/use-dock-face.tsx",
      "apps/web/src/components/dock/url-face.tsx",
      "apps/web/src/components/discover/cartridge-shelf.tsx",
    ],
    route: "/discover",
    run: async ({ page }) => {
      await page.route("https://kapow.vibedgames.com/**", async (route) => {
        await route.fulfill({ body: "<!doctype html>", contentType: "text/html" });
      });
      await page.getByRole("link", { name: "Kapow!" }).click();
      await page.waitForURL((url) => url.searchParams.get("game") === "kapow");
      const address = await page.getByLabel("Game URL").inputValue({ timeout: SEEN_WITHIN_MS });

      if (address !== "https://kapow.vibedgames.com") {
        throw new Error(`the dock shows ${address}`);
      }

      await page.getByRole("link", { name: "Discover" }).click();
      await page.getByLabel("Search games").waitFor({ timeout: SEEN_WITHIN_MS });
      await page
        .getByRole("link", { name: "Kapow!" })
        .click({ timeout: SEEN_WITHIN_MS, trial: true });

      return [address, "Search games, back on Discover"];
    },
    signsInItself: true,
    summary: "Put a cartridge in the dock, see its game open, then get it back on the shelf",
  },
  login: {
    files: [
      "apps/web/src/components/auth/auth-form.tsx",
      "apps/web/src/auth/auth-failure.ts",
      "apps/web/src/auth/sign-in-code.ts",
      "apps/web/src/components/site/account-menu.tsx",
      "apps/web/src/components/site/account.ts",
    ],
    route: "/auth/login",
    run: async ({ page }) => {
      await page.locator("[data-test='email-input']").fill(SEEDED_EMAIL);
      await page.getByRole("button", { name: "Continue with email" }).click();
      const sent = await see(page, "We sent a");
      const field = page.locator("[data-test='code-input']");
      const code = mintSignInCode();
      await field.fill(wrongCodeFor(code));
      const refused = await see(page, "That code isn't right");
      await page.locator("[data-test='code-input']:not([disabled])").waitFor();
      await field.fill(code);
      await page.waitForURL("**/home", { timeout: SEEN_WITHIN_MS });

      const accountMenu = page.getByRole("button", { name: "Account menu" });
      await accountMenu.click();
      await page.getByRole("menuitem", { name: "Sign out" }).click({ timeout: SEEN_WITHIN_MS });
      await page.waitForURL((url) => url.pathname !== "/home", { timeout: SEEN_WITHIN_MS });
      await accountMenu.filter({ hasNotText: /\S/u }).click({ timeout: SEEN_WITHIN_MS });
      await page.getByRole("menuitem", { name: "Sign in" }).waitFor({ timeout: SEEN_WITHIN_MS });

      return [sent, refused, "Sign out, once signed in", "Sign in, once signed out"];
    },
    signsInItself: true,
    summary: "Sign in with an emailed code, after one wrong code, then sign out",
  },
  crash: {
    files: [
      "apps/web/src/components/site/crash-page.tsx",
      "apps/web/src/components/site/dead-end.tsx",
      "apps/web/src/router.tsx",
    ],
    route: "/home",
    run: async ({ page }) => {
      await page.route("**/games/list**", async (route) => {
        await route.fulfill({ json: { json: { games: [null] } } });
      });
      await page.reload();

      return [await see(page, "Something broke"), await see(page, "Try again")];
    },
    signsInItself: false,
    summary: "Feed a page data it cannot draw, and get our crash page in its place",
  },
  "not-found": {
    files: [
      "apps/web/src/components/site/not-found.tsx",
      "apps/web/src/components/site/dead-end.tsx",
    ],
    route: "/some/old/link",
    run: async ({ page }) => {
      const found = [await see(page, "Page not found"), await see(page, "/some/old/link")];
      await page.getByRole("link", { name: "Discover games" }).click();
      await page.waitForURL("**/discover");

      return found;
    },
    signsInItself: true,
    summary: "Open a page that is not there, then leave it for Discover",
  },
  "text-pages": {
    files: [
      "apps/web/src/components/site/prose.tsx",
      "apps/web/src/routes/_site/docs.tsx",
      "apps/web/src/routes/_site/about.tsx",
      "apps/web/src/routes/_site/contact.tsx",
      "apps/web/src/routes/_site/install.index.tsx",
    ],
    route: "/install",
    run: async ({ page }) => {
      await page.waitForURL("**/install/cli");
      await page.getByRole("link", { exact: true, name: "Docs" }).click();
      await page.getByRole("link", { exact: true, name: "MCP tools" }).first().click();
      await page.waitForURL("**/docs#mcp-tools");
      const found = [await see(page, "Publish and manage games")];
      await page.getByRole("link", { exact: true, name: "About" }).click();
      found.push(await see(page, "The right vocabulary"));
      await page.getByRole("link", { exact: true, name: "Contact" }).click();

      return [...found, await see(page, "Open an issue")];
    },
    signsInItself: true,
    summary: "Open the install page, then read the docs, About and Contact",
  },
  "my-games": {
    files: [
      "apps/web/src/routes/_account/home.tsx",
      "apps/web/src/components/home/game-row.tsx",
      "apps/web/src/components/home/owned-game.ts",
      "apps/web/src/components/cartridge/cartridge.tsx",
    ],
    route: "/home",
    run: async ({ baseUrl, page, stamp }) => {
      const name = `E2E ${stamp}`;
      const slug = `e2e-${stamp}`;
      const headers = { origin: baseUrl };

      const response = await page.request.post(`${baseUrl}/api/v1/games/deploy`, {
        data: {
          files: [{ content: "<!doctype html><title>E2E</title>", path: "index.html" }],
          name,
          publish: true,
          slug,
        },
        headers,
      });

      if (!response.ok()) {
        throw new Error(`no game to show: HTTP ${response.status()} ${await response.text()}`);
      }

      try {
        await page.reload();
        await page.getByRole("link", { name: `Play ${name}` }).waitFor({ timeout: SEEN_WITHIN_MS });
        await page.getByRole("button", { name: `Options for ${name}` }).click();
        await page.getByRole("menuitem", { name: "Delete" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
        const deleted = await see(page, "Game deleted");
        await page.getByRole("link", { name: `Play ${name}` }).waitFor({ state: "detached" });

        return [name, deleted];
      } finally {
        await page.request.post(`${baseUrl}/api/v1/games/delete`, { data: { slug }, headers });
      }
    },
    signsInItself: false,
    summary: "See a game you deployed in your list, then delete it from its menu",
  },
  "credit-code": {
    files: [
      "apps/web/src/components/admin/invite-admin.tsx",
      "apps/web/src/components/account/form-dialog.tsx",
    ],
    route: "/references",
    run: async ({ baseUrl, page }) => {
      await signInAsAdmin(page, baseUrl);
      await page.goto(`${baseUrl}/admin/codes`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Create code" }).click();
      const form = page.getByRole("dialog");
      await form.getByRole("button", { name: "Create code" }).click();
      const ready = await see(page, "Your code is ready");
      const link = (await page.getByRole("dialog").locator("code").textContent()) ?? "";
      const code = new URL(link).searchParams.get("invite") ?? "";
      await page.keyboard.press("Escape");

      const row = page.getByRole("listitem").filter({ hasText: code });
      await row
        .getByRole("button", { name: `Options for ${code}` })
        .click({ timeout: SEEN_WITHIN_MS });
      await page.getByRole("menuitem", { name: "Revoke" }).click();
      await row.getByText("Revoked").waitFor({ timeout: SEEN_WITHIN_MS });

      return [ready, `${code} revoked`];
    },
    signsInItself: true,
    summary: "Create a credit code as an admin, get its link, then revoke it",
  },
  "grant-credits": {
    files: [
      "apps/web/src/components/admin/user-admin.tsx",
      "apps/web/src/components/account/form-dialog.tsx",
    ],
    route: "/references",
    run: async ({ baseUrl, page, stamp }) => {
      const email = `e2e-${stamp}@example.com`;
      await signInAsAdmin(page, baseUrl);
      await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Add user" }).click();
      const form = page.getByRole("dialog");
      await form.getByRole("textbox", { name: "Name" }).fill(`E2E ${stamp}`);
      await form.getByRole("textbox", { name: "Email" }).fill(email);
      await form.getByRole("button", { name: "Add user" }).click();
      const added = await see(page, "User added");

      const row = page.getByRole("listitem").filter({ hasText: email });
      await row
        .getByRole("button", { name: `Grant credits to ${email}` })
        .click({ timeout: SEEN_WITHIN_MS });
      await form.getByRole("spinbutton", { name: "Amount (USD)" }).fill("7.5");
      await form.getByRole("button", { name: "Grant" }).click();
      await row.getByText("$7.50").waitFor({ timeout: SEEN_WITHIN_MS });

      return [added, `${email} has $7.50`];
    },
    signsInItself: true,
    summary: "Add a user as an admin, then grant them credits",
  },
  source: {
    files: [
      "apps/web/src/routes/_site/source.$slug.tsx",
      "apps/web/src/routes/api/games.$slug.source.$commit.$.ts",
      "packages/service/src/games/game-source.ts",
      "scripts/e2e/artifacts-fake.ts",
    ],
    route: "/home",
    run: async ({ baseUrl, page }) => {
      const fake = await startArtifactsFake();

      try {
        await page.goto(`${baseUrl}/source/remix-demo`, { waitUntil: "networkidle" });

        if (await page.getByText("No source to show").isVisible()) {
          throw new Error(
            `the dev server reads no source: set ARTIFACTS_ACCOUNT_ID="local", ARTIFACTS_API_TOKEN="local" and ARTIFACTS_API_BASE_URL="http://127.0.0.1:${ARTIFACTS_FAKE_PORT}" in .env, restart pnpm dev:web, and re-run pnpm bootstrap --yes`,
          );
        }

        const readme = await see(page, "A seeded game for the source page flow.");
        const leftPrivate = page.getByRole("button", { name: "Make remixable" });

        if (await leftPrivate.isVisible()) {
          await leftPrivate.click();
          await see(page, "Anyone can read and remix this source.");
        }

        await page
          .getByRole("navigation", { name: "Files" })
          .getByRole("button", { name: "src/main.ts" })
          .click();
        const opened = await see(page, SEEDED_SOURCE_FILES.get("src/main.ts")?.trim() ?? "");
        await page.getByRole("button", { name: "Make private" }).click();
        const hidden = await see(page, "Only you can see this source now");
        await page.getByRole("button", { name: "Make remixable" }).click();
        const shared = await see(page, "Anyone can now read and remix this game");
        const reread = await see(page, "Anyone can read and remix this source.");

        return [readme, opened, hidden, shared, reread];
      } finally {
        await fake.close();
      }
    },
    signsInItself: false,
    summary: "Read a game's source, open a file, make it private, then remixable again",
  },
  "profile-name": {
    files: [`${SETTINGS}/profile-settings.tsx`],
    route: "/settings",
    run: async ({ page, stamp }) => {
      await page.getByRole("textbox", { exact: true, name: "Name" }).fill(`E2E ${stamp}`);
      await page.getByRole("button", { name: "Save" }).click();

      return [await see(page, "Name updated")];
    },
    signsInItself: false,
    summary: "Change your display name from settings",
  },
  references: {
    files: [
      "apps/web/src/components/admin/add-references.tsx",
      "apps/web/src/components/admin/reference-admin.tsx",
      "apps/web/src/components/admin/reference-editor.tsx",
      "apps/web/src/components/admin/use-manage-reference.ts",
      "apps/web/src/routes/_site/references.tsx",
      "apps/web/src/components/dock/library-face.tsx",
      "apps/web/src/components/references/use-library.ts",
      "apps/web/src/components/references/reference-grid.tsx",
      "apps/web/src/components/references/reference-detail.tsx",
      "apps/web/src/components/references/reference-panel.tsx",
      "apps/web/src/components/references/stage.ts",
      "apps/web/src/routes/_site/references.$id.tsx",
      "packages/service/src/references/reference-prefabs.ts",
      "packages/service/src/references/reference-store.ts",
    ],
    route: "/references",
    run: async ({ baseUrl, page, stamp }) => {
      const name = `E2E spark ${stamp}`;
      await signInAsAdmin(page, baseUrl);
      await page.goto(`${baseUrl}/admin/references`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Add references" }).click();
      await page.getByLabel("Choose files").setInputFiles({
        buffer: packSpark(name),
        mimeType: "application/gzip",
        name: "spark.tgz",
      });
      await see(page, "Reference added");
      const row = page.getByRole("listitem").filter({ hasText: name });
      await row.getByRole("link", { name }).click({ timeout: SEEN_WITHIN_MS });
      await page.getByRole("button", { name: "Publish" }).click({ timeout: SEEN_WITHIN_MS });
      await page.getByRole("button", { name: "Unpublish" }).waitFor({ timeout: SEEN_WITHIN_MS });

      await page.goto(`${baseUrl}/references`, { waitUntil: "networkidle" });
      const search = page.getByLabel("Search references");
      await search.fill("nothing-by-this-name");
      const missing = await see(page, "No references match");
      await search.fill(stamp);
      await page.getByRole("link", { name }).click({ timeout: SEEN_WITHIN_MS });
      await page.waitForURL(`${baseUrl}/references/e2e-spark?q=${stamp}`);
      const shown = await see(page, name);
      await page.waitForFunction(
        () =>
          (document.querySelector<HTMLVideoElement>("section video")?.readyState ?? 0) >=
          HTMLMediaElement.HAVE_METADATA,
        undefined,
        { timeout: SEEN_WITHIN_MS },
      );
      await page.getByRole("button", { name: "It lands" }).click();
      await page.waitForFunction(
        () => document.querySelector<HTMLVideoElement>("section video")?.currentTime === 1,
      );
      await page.keyboard.press("Escape");
      await page.waitForURL(`${baseUrl}/references?q=${stamp}`);
      await page.locator("section video").waitFor({ state: "detached", timeout: SEEN_WITHIN_MS });

      await page.goto(`${baseUrl}/admin/references`, { waitUntil: "networkidle" });
      await row
        .getByRole("button", { name: `Options for ${name}` })
        .click({ timeout: SEEN_WITHIN_MS });
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
      await row.waitFor({ state: "detached", timeout: SEEN_WITHIN_MS });

      return [missing, shown, `${name} gone after Delete`];
    },
    signsInItself: true,
    summary:
      "Upload an effect as an admin, publish it, find it with the search, open it from the grid, jump its video to the impact, close it, delete it",
  },
} satisfies Record<string, Flow>;

export type FlowName = keyof typeof FLOWS;
