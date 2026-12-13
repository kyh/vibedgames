export type * from "../../../../packages/multiplayer/src/net-stats.ts";

export type * from "../../../../packages/playtest/src/index.ts";

declare global {
  var __NET_CHECK_FRAMES__: number | undefined;
}
