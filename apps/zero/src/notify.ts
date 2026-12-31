import { spawn } from "node:child_process";
import { bestEffort } from "./best-effort.ts";
import { inheritedEnv, notifyCommand } from "./env.ts";

const esc = (s: string) => s.replaceAll("\\", "\\\\").replaceAll('"', '\\"');

/**
 * Best-effort operator notification for events that block on a human: a build
 * awaiting deploy approval, a checkpoint window, a rate-limit stall. The loop
 * runs unattended for hours — journal entries alone don't reach anyone.
 *
 * Channel resolution: if ZERO_NOTIFY is set it's run via `sh -c` with
 * ZERO_NOTIFY_TITLE / ZERO_NOTIFY_MESSAGE in the environment (point it
 * at ntfy, a Slack webhook curl, terminal-notifier, …). Otherwise on macOS a
 * native notification is posted via osascript. Elsewhere it's a no-op. Always
 * fire-and-forget: a broken notifier must never stall or crash the loop.
 */
export const notifyOperator = (title: string, message: string) => {
  const custom = notifyCommand();

  bestEffort(() => {
    if (custom !== undefined) {
      spawn("sh", ["-c", custom], {
        detached: true,
        env: { ...inheritedEnv(), ZERO_NOTIFY_MESSAGE: message, ZERO_NOTIFY_TITLE: title },
        stdio: "ignore",
      }).unref();

      return;
    }

    if (process.platform === "darwin") {
      spawn(
        "osascript",
        ["-e", `display notification "${esc(message)}" with title "${esc(title)}"`],
        { detached: true, stdio: "ignore" },
      ).unref();
    }
  });
};
