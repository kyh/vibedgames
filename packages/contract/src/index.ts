import type {
  InferRouterContractInputs,
  InferRouterContractOutputs,
  RouterContractClient,
} from "@orpc/contract";

import { adminContract } from "./admin/admin-contract.ts";
import { assetContract } from "./asset/asset-contract.ts";
import { apiKeyContract } from "./auth/api-key-contract.ts";
import { authContract } from "./auth/auth-contract.ts";
import { connectedAppsContract } from "./auth/connected-apps-contract.ts";
import { blenderContract } from "./blender/blender-contract.ts";
import { creditsContract } from "./credits/credits-contract.ts";
import { gamesContract } from "./games/games-contract.ts";
import { generateContract } from "./generate/generate-contract.ts";
import { modelContract } from "./model/model-contract.ts";
import { playtestContract } from "./playtest/playtest-contract.ts";
import { referencesContract } from "./references/references-contract.ts";
import { reportContract } from "./report/report-contract.ts";
import { waitlistContract } from "./waitlist/waitlist-contract.ts";

/** The API's single source of truth: @repo/service implements it, clients type against it. */
export const contract = {
  admin: adminContract,
  apiKeys: apiKeyContract,
  asset: assetContract,
  auth: authContract,
  blender: blenderContract,
  connectedApps: connectedAppsContract,
  credits: creditsContract,
  games: gamesContract,
  generate: generateContract,
  model: modelContract,
  playtest: playtestContract,
  references: referencesContract,
  report: reportContract,
  waitlist: waitlistContract,
};

export type Contract = typeof contract;

export type ContractClient = RouterContractClient<Contract>;

/**
 * Inference helpers for input types
 * @example
 * type SourceInput = RouterInputs['games']['source']
 *      ^? { slug: string }
 **/
export type RouterInputs = InferRouterContractInputs<Contract>;

/**
 * Inference helpers for output types
 * @example
 * type MeOutput = RouterOutputs['auth']['me']
 *      ^? { email: string; id: string; name: string; role: string | null }
 **/
export type RouterOutputs = InferRouterContractOutputs<Contract>;
