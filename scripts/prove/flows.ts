import { CLI_OAUTH_CLIENT_ID, CLI_OAUTH_SCOPES } from "@repo/contract/cli";
import type { Page } from "playwright-core";
import { z } from "zod";

import { describeResponse, mintSignInCode, SEEDED_EMAIL } from "../app-session.ts";

/** What a flow gets: a page on its route, signed in unless the flow does that, and the run's stamp. */
interface FlowContext {
  readonly page: Page;
  readonly baseUrl: string;
  readonly stamp: string;
}

/** One feature an agent can reach directly, and the words on screen that prove it worked. */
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

const wrongCodeFor = (code: string) => (code === "000000" ? "111111" : "000000");

const SETTINGS = "apps/web/src/components/settings";

/** Every flow `pnpm prove` can drive, by name. `pnpm prove --list` prints this map. */
export const FLOWS = {
  "api-key": {
    files: [`${SETTINGS}/api-key-settings.tsx`],
    route: "/settings",
    run: async ({ page, stamp }) => {
      const name = `proved-${stamp}`;
      await page.getByRole("textbox", { name: "Key name" }).fill(name);
      await page.getByRole("button", { name: "Create key" }).click();
      const row = page.getByRole("listitem").filter({ hasText: name });
      await row.waitFor({ timeout: SEEN_WITHIN_MS });
      await row.getByRole("button", { name: "Revoke" }).click();
      await row.waitFor({ state: "detached", timeout: SEEN_WITHIN_MS });

      return [name, `${name} gone after Revoke`];
    },
    signsInItself: false,
    summary: "Create an API key, see it listed, then revoke it",
  },
  "device-approve": {
    files: [
      "apps/web/src/routes/device.tsx",
      "apps/web/src/components/oauth/device-approval.tsx",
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
  login: {
    files: [
      "apps/web/src/components/auth/auth-form.tsx",
      "apps/web/src/auth/auth-failure.ts",
      "apps/web/src/auth/sign-in-code.ts",
      "apps/web/src/components/site/account-menu.tsx",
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

      const home = await see(page, "No games yet");
      await page.getByRole("button", { name: "Account menu" }).click();
      await page.getByRole("menuitem", { name: "Sign out" }).click();
      await page.waitForURL((url) => url.pathname !== "/home", { timeout: SEEN_WITHIN_MS });
      await page.getByRole("button", { name: "Account menu" }).click();
      await page.getByRole("menuitem", { name: "Sign in" }).waitFor({ timeout: SEEN_WITHIN_MS });

      return [sent, refused, home, "Sign in, once signed out"];
    },
    signsInItself: true,
    summary: "Sign in with an emailed code, after one wrong code, then sign out",
  },
  "profile-name": {
    files: [`${SETTINGS}/profile-settings.tsx`],
    route: "/settings",
    run: async ({ page, stamp }) => {
      await page.getByRole("textbox", { exact: true, name: "Name" }).fill(`Proved ${stamp}`);
      await page.getByRole("button", { name: "Save" }).click();

      return [await see(page, "Name updated")];
    },
    signsInItself: false,
    summary: "Change your display name from settings",
  },
} satisfies Record<string, Flow>;

export type FlowName = keyof typeof FLOWS;
