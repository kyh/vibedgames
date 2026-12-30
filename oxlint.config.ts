import { defineConfig } from "oxlint";
import outtrue from "outtrue/configs/strict.json" with { type: "json" };
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import landmines from "ultracite/oxlint/landmines";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";

const jsonPayloadModules = [
  "games/battle-arena/src/net/snapshot.ts",
  "games/battle-arena/src/render/fx-bolt.ts",
  "games/battle-arena/src/render/fx-pillar.ts",
  "games/battle-arena/src/render/fx-ribbon.ts",
  "games/battle-arena/src/render/fx-void.ts",
  "games/battle-arena/src/render/telegraph.ts",
  "games/battle-arena/src/sim/types.ts",
  "games/kapow/src/net/wire.ts",
  "games/crazy-waymo/src/render/sky.ts",
  "games/crazy-waymo/src/shared/types.ts",
  "games/crazy-waymo/src/world/city.ts",
  "games/crazy-waymo/src/world/furniture.ts",
  "games/crazy-waymo/src/world/parcel-pack.ts",
  "games/crazy-waymo/src/world/quantized-geometry.ts",
  "games/crazy-waymo/src/world/world-bin.ts",
  "games/lunerfall/src/data/actor-presentation.ts",
  "games/lunerfall/src/data/animations.ts",
  "games/lunerfall/src/data/relics.ts",
  "games/lunerfall/src/entities/boss-body.ts",
  "games/lunerfall/src/entities/enemy-body.ts",
  "games/lunerfall/src/entities/player-body.ts",
  "games/lunerfall/src/net/checkpoint.ts",
  "games/lunerfall/src/net/snapshot.ts",
  "games/lunerfall/src/sys/director.ts",
  "games/lunerfall/src/sys/nav.ts",
  "games/lunerfall/src/sys/world.ts",
  "games/moba/src/net/snapshot.ts",
  "games/moba/src/sim/math.ts",
  "games/moba/src/sim/types.ts",
  "games/starfall/src/shared/constants.ts",
  "games/starfall/src/trailer/trailer-director.ts",
  "games/showdown/src/net/presentation.ts",
  "games/showdown/src/net/snapshot.ts",
];

const noDatabase = {
  group: ["@repo/db", "@repo/db/**"],
  message:
    "Only @repo/service, apps/games and apps/web/src/auth/server.ts hold a D1 binding. Go through an oRPC procedure.",
};

const noService = {
  group: ["@repo/service", "@repo/service/**"],
  message: "@repo/service is server code. Type against @repo/contract.",
};

const noNode = {
  group: ["node:*"],
  message:
    "@repo/contract ships to browsers and the CLI bundle. Node built-ins belong in @repo/service.",
};

export default defineConfig({
  extends: [core, react, antiSlop, landmines],
  jsPlugins: [...landmines.jsPlugins, ...outtrue.jsPlugins, "./scripts/lint/vibedgames-plugin.ts"],
  settings: {
    outtrue: {
      alias: { "#/": "src/", "@repo/ui/components/": "../../packages/ui/src/components/" },
      primitives: ["@repo/ui/components/", "src/components"],
    },
  },
  options: { denyWarnings: true, reportUnusedDisableDirectives: "error", typeAware: true },
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    "*.generated.ts",
    ".agents",
    ".claude",
    ".codex",
    ".conductor",
    ".playwright-mcp",
    "sandbox",
    "games/strikeforce/src/core/strikeforce-core.js",
  ],
  overrides: [
    {
      files: ["apps/**", "packages/**"],
      rules: {
        ...outtrue.rules,
        "outtrue/index-in-sync": "off",
        "outtrue/layout-only-classname": [
          "error",
          {
            allow: ["^capitalize$", "^cursor-"],
            allowFor: {
              Logo: ["^bg-", "^rounded-", "^text-"],
              Skeleton: ["^rounded", "^text-"],
              Spinner: ["^text-"],
            },
          },
        ],
        "outtrue/logical-properties": "off",
        "outtrue/text-contrast": ["error", { level: "AA" }],
      },
    },
    {
      files: ["**/env.ts", "games/*/tools/**", "references/lab/capture.ts"],
      rules: { "node/no-process-env": "off" },
    },
    {
      files: ["references/effects/**"],
      rules: {
        "anti-slop/no-shape-in-symbol-names": "off",
        "landmines-style/no-comments": "off",
        "no-empty-function": "off",
        "no-inline-comments": "off",
      },
    },
    ...tanstack.overrides.map((override) => ({
      ...override,
      files: override.files.map((glob) => `apps/web/${glob}`),
    })),
    {
      files: jsonPayloadModules,
      rules: { "typescript/consistent-type-definitions": "off" },
    },
    {
      files: ["apps/web/**"],
      excludeFiles: ["apps/web/src/auth/server.ts"],
      rules: { "no-restricted-imports": ["error", { patterns: [noDatabase] }] },
    },
    {
      files: ["apps/cli/**", "apps/party/**", "packages/ui/**", "packages/contract/**"],
      rules: { "no-restricted-imports": ["error", { patterns: [noDatabase, noService] }] },
    },
    {
      files: ["packages/contract/src/**"],
      excludeFiles: ["**/*.test.ts"],
      rules: { "no-restricted-imports": ["error", { patterns: [noDatabase, noService, noNode] }] },
    },
    {
      files: ["packages/ui/**"],
      rules: {
        "outtrue/layout-only-classname": "off",
        "outtrue/no-important": ["error", { allow: ["^top-1/2!$"] }],
        "outtrue/no-reach-in-selectors": "off",
      },
    },
  ],
  rules: {
    "import/extensions": ["error", "always", { checkTypeImports: true, ignorePackages: true }],
    "anti-slop/require-safety-comment-for-type-assertion": "off",
    "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
    "typescript/no-floating-promises": [
      "error",
      {
        allowForKnownSafeCalls: [
          { from: "package", package: "node:test", name: ["describe", "it", "suite", "test"] },
        ],
      },
    ],
    "landmines-testing/no-fixed-sleep": [
      "error",
      { allow: { "apps/party/test/integration.test.ts": 1 } },
    ],
    "node/no-process-env": "error",
    "vibedgames/no-auth-fetch-options": "error",
    "no-use-before-define": ["error", { functions: false, variables: false }],
    "typescript/switch-exhaustiveness-check": [
      "error",
      { considerDefaultExhaustiveForUnions: true },
    ],
  },
});
