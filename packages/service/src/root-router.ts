import { adminRouter } from "./admin/admin-router.ts";
import { assetRouter } from "./asset/asset-router.ts";
import { apiKeyRouter } from "./auth/api-key-router.ts";
import { authRouter } from "./auth/auth-router.ts";
import { connectedAppsRouter } from "./auth/connected-apps-router.ts";
import { blenderRouter } from "./blender/blender-router.ts";
import { creditsRouter } from "./credits/credits-router.ts";
import { gamesRouter } from "./games/games-router.ts";
import { generateRouter } from "./generate/generate-router.ts";
import { modelRouter } from "./model/model-router.ts";
import { os } from "./orpc.ts";
import { playtestRouter } from "./playtest/playtest-router.ts";
import { referencesRouter } from "./references/references-router.ts";
import { reportRouter } from "./report/report-router.ts";
import { waitlistRouter } from "./waitlist/waitlist-router.ts";

/** `os.router` fails to compile if any contract procedure is missing or mistyped. */
export const appRouter = os.router({
  admin: adminRouter,
  apiKeys: apiKeyRouter,
  asset: assetRouter,
  auth: authRouter,
  blender: blenderRouter,
  connectedApps: connectedAppsRouter,
  credits: creditsRouter,
  games: gamesRouter,
  generate: generateRouter,
  model: modelRouter,
  playtest: playtestRouter,
  references: referencesRouter,
  report: reportRouter,
  waitlist: waitlistRouter,
});

export type AppRouter = typeof appRouter;
