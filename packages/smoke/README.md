# @repo/smoke

What the example games' browser and online tests (`tools/*.mts`) share. Node only, internal, and imported as a dev dependency.

| Export                 | What it does                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| `startVite`            | Starts a game's dev server on a port and resolves once it answers. Pages dial the local party server |
| `reachable`            | Whether anything answers a URL                                                                       |
| `poll`                 | Reads until a value is accepted, or gives `null` at the deadline                                     |
| `inSequence`, `repeat` | Run async steps one after another                                                                    |
| `createReport`         | Prints each check as it lands and counts the failures                                                |
| `flagValue`            | Reads `--name <value>` from the command line                                                         |
| `parseJson`            | Parses JSON a zod schema accepts                                                                     |
| `SKIP_DRAWING`         | Page script for online tests: WebGL draws nothing, so a 3D game runs at full speed without a GPU     |

```ts
import { createReport, poll, startVite } from "@repo/smoke";

const report = createReport();
const vite = await startVite({ gameDir, port: 5199 });

const joined = await poll(countPlayers, (players) => players === 2, { timeoutMs: 10_000 });
report.check(joined !== null, "both players are in the room");

vite.kill();
process.exitCode = report.failures > 0 ? 1 : 0;
```

A game's online test runs with `pnpm --filter @repo/<game> test:online` and needs `pnpm dev:party`. Run one or two at a time: more compete for the machine and fail on timing. CI's `online` job runs Battle Arena, Ancients (`moba`), Pacman and Showdown on every push and pull request.

Wait for what the game says, never for a number of seconds: poll the match clock, a position or a claim with `poll`. Machines without a GPU run a game slower than its clock. The first page to join a room hosts it, so open the guest's page after the host has joined.
