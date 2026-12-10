import { defineCommand } from "citty";
import { consola } from "consola";

import { clearConfig, getConfig } from "../lib/config.ts";
import { revokeLogin } from "../lib/oauth.ts";

export const logoutCommand = defineCommand({
  meta: {
    description: "Sign out and remove the saved login.",
    name: "logout",
  },
  run: async () => {
    const config = getConfig();

    if (config && !(await revokeLogin(config))) {
      consola.warn(
        "vibedgames didn't end this login, so only this computer forgets it. Disconnect it in Settings to stop it now.",
      );
    }

    clearConfig();
    consola.success("Logged out");
  },
});
