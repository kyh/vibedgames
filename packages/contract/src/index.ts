import type {
  InferContractRouterInputs,
  InferContractRouterOutputs,
  RouterContractClient,
} from "@orpc/contract";

import { adminContract } from "./admin/admin-contract.ts";
import { assetContract } from "./asset/asset-contract.ts";
import { apiKeyContract } from "./auth/api-key-contract.ts";
import { authContract } from "./auth/auth-contract.ts";
import { connectedAppsContract } from "./auth/connected-apps-contract.ts";
import { creditsContract } from "./credits/credits-contract.ts";
import { deployContract } from "./deploy/deploy-contract.ts";
import { generateContract } from "./generate/generate-contract.ts";
import { playtestContract } from "./playtest/playtest-contract.ts";
import { waitlistContract } from "./waitlist/waitlist-contract.ts";

/** The API's single source of truth: @repo/service implements it, clients type against it. */
export const contract = {
  admin: adminContract,
  apiKeys: apiKeyContract,
  asset: assetContract,
  auth: authContract,
  connectedApps: connectedAppsContract,
  credits: creditsContract,
  deploy: deployContract,
  generate: generateContract,
  playtest: playtestContract,
  waitlist: waitlistContract,
};

export type Contract = typeof contract;

export type ContractClient = RouterContractClient<Contract>;

/**
 * Inference helpers for input types
 * @example
 * type ForwardInput = RouterInputs['generate']['forward']
 *      ^? { method: "GET" | "POST" | "PUT" | "DELETE"; path: string; … }
 **/
export type RouterInputs = InferContractRouterInputs<Contract>;

/**
 * Inference helpers for output types
 * @example
 * type MeOutput = RouterOutputs['auth']['me']
 *      ^? { email: string; id: string; name: string; role: string | null }
 **/
export type RouterOutputs = InferContractRouterOutputs<Contract>;
