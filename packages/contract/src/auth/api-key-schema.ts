import { z } from "zod";

import { API_KEY_NAME_LENGTH } from "./auth-limits.ts";

export const createApiKeyInput = z.object({
  expiresInDays: z.number().int().min(1).max(3650).nullable().default(null),
  name: z.string().trim().min(1).max(API_KEY_NAME_LENGTH),
});

export const revokeApiKeyInput = z.object({ id: z.string() });
