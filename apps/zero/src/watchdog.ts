const TICK_MS = 5000;

const fmtMs = (ms: number) =>
  ms >= 60_000 ? `${Math.round(ms / 60_000)}m` : `${Math.round(ms / 1000)}s`;

/**
 * Watches one agent session. Calls `onTimeout` with the reason when it has been silent for
 * `idleTimeoutMs`, or has run for `maxSessionMs` in all; 0 turns either off. Only time the computer
 * is awake counts: an agent can't answer while a closed laptop sleeps, and goes on after it. `poke`
 * says that the session is alive.
 */
export const startWatchdog = (
  { idleTimeoutMs, maxSessionMs }: { idleTimeoutMs: number; maxSessionMs: number },
  onTimeout: (reason: string) => void,
) => {
  let last = Date.now();
  let silent = 0;
  let total = 0;

  const timer = setInterval(() => {
    const now = Date.now();
    const awake = Math.min(Math.max(0, now - last), 2 * TICK_MS);

    last = now;
    silent += awake;
    total += awake;

    const idle = idleTimeoutMs > 0 && silent >= idleTimeoutMs;

    if (idle || (maxSessionMs > 0 && total >= maxSessionMs)) {
      clearInterval(timer);
      onTimeout(
        idle ? `no output for ${fmtMs(idleTimeoutMs)}` : `ran longer than ${fmtMs(maxSessionMs)}`,
      );
    }
  }, TICK_MS);

  timer.unref?.();

  return {
    poke: () => {
      silent = 0;
    },
    stop: () => {
      clearInterval(timer);
    },
  };
};
