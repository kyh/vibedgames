import { setTimeout as sleep } from "node:timers/promises";

import type { Config } from "./config.ts";
import { OAuthError, pollDeviceToken } from "./oauth.ts";

const SLOW_DOWN_STEP_MS = 5000;

/** What `vg login` was handed: the code to poll for, how often, and for how long (seconds). */
export interface DeviceGrant {
  deviceCode: string;
  expiresIn: number;
  interval: number;
}

/**
 * Polls until the person answers, slowing down when asked or when a request fails, and never once
 * the code has expired: null when it runs out first. A denial or any other refusal is thrown as its
 * `OAuthError`.
 */
export const awaitDeviceLogin = async (baseUrl: string, device: DeviceGrant) => {
  const deadline = Date.now() + device.expiresIn * 1000;

  const poll: (intervalMs: number) => Promise<Config | null> = async (intervalMs) => {
    if (Date.now() + intervalMs >= deadline) {
      return null;
    }

    await sleep(intervalMs);

    try {
      return await pollDeviceToken(baseUrl, device.deviceCode);
    } catch (error) {
      const code = error instanceof OAuthError ? error.code : "server_error";

      if (code === "slow_down" || code === "server_error") {
        return await poll(intervalMs + SLOW_DOWN_STEP_MS);
      }

      if (code === "authorization_pending") {
        return await poll(intervalMs);
      }

      throw error;
    }
  };

  return await poll(device.interval * 1000);
};
