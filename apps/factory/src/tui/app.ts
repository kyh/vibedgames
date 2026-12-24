import type { AppOptions, Frame, Key } from "tui";

import type { AppController, SetupForm } from "./controller.ts";
import { createDashboard } from "./dashboard.ts";
import { createSetupScreen } from "./setup-screen.ts";
import type { TuiStore } from "./store.ts";

/**
 * The factory's view and keys over its store, apart from the terminal, so a test app can drive
 * them. Every key is taken, so Ctrl+C reaches the controller instead of ending the app.
 */
export const createApp = ({
  store,
  controller,
  prefill,
  now = Date.now,
}: {
  store: TuiStore;
  controller: AppController;
  prefill: SetupForm;
  now?: () => number;
}) => {
  const setup = createSetupScreen(controller, prefill);
  const dashboard = createDashboard(controller);

  const view = (frame: Frame) => {
    const snapshot = store.getSnapshot();

    if (snapshot.screen === "setup") {
      setup.view(frame, snapshot);
    } else {
      dashboard.view(frame, snapshot, now());
    }
  };

  const keys = (key: Key) => {
    const snapshot = store.getSnapshot();

    if (snapshot.screen === "setup") {
      setup.keys(key, snapshot.steam);
    } else {
      dashboard.keys(key, snapshot);
    }

    return true;
  };

  return { keys, view } satisfies Pick<AppOptions, "keys" | "view">;
};
