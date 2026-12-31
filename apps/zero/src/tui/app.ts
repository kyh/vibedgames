import type { AppOptions, Frame, Key } from "tui";

import type { AppController, SetupForm } from "./controller.ts";
import { createDashboard } from "./dashboard.ts";
import { createProjectScreen } from "./project-screen.ts";
import { createSetupScreen } from "./setup-screen.ts";
import type { TuiStore } from "./store.ts";

/**
 * Zero's view and keys over its store, apart from the terminal, so a test app can drive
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
  const project = createProjectScreen(controller);

  const view = (frame: Frame) => {
    const snapshot = store.getSnapshot();

    if (snapshot.screen === "setup") {
      setup.view(frame, snapshot.setupError);
    } else if (snapshot.project === null) {
      dashboard.view(frame, snapshot, now());
    } else {
      project.view(frame, { ...snapshot, project: snapshot.project }, now());
    }
  };

  const keys = (key: Key) => {
    const snapshot = store.getSnapshot();

    if (snapshot.screen === "setup") {
      setup.keys(key);
    } else if (snapshot.project === null) {
      dashboard.keys(key, snapshot);
    } else {
      project.keys(key, { ...snapshot, project: snapshot.project });
    }

    return true;
  };

  return { keys, view } satisfies Pick<AppOptions, "keys" | "view">;
};
