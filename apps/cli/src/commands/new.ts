import { parseJson } from "@repo/contract/json";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { defineCommand } from "citty";
import { consola } from "consola";
import { SLUG_RE } from "../lib/config-file.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { fetchTemplate, parseTemplateSpec } from "../lib/template-source.ts";
import type { TemplateSpec } from "../lib/template-source.ts";
import { copyTemplate } from "../lib/templates.ts";
import { isJsonObject, isJsonString } from "../lib/types.ts";
import type { JsonObject, JsonValue } from "../lib/types.ts";

type EnginePreset =
  | {
      kind: "bundled";
      template: string;
      label: string;
      skill: string;
    }
  | {
      kind: "remote";
      template: TemplateSpec;
      label: string;
      skill: string;
    };

const ENGINES = new Map<string, EnginePreset>([
  [
    "phaser",
    {
      kind: "bundled",
      label: "Phaser 4 + Vite + TypeScript",
      skill: "use-phaser",
      template: "phaser",
    },
  ],
  [
    "threejs",
    {
      kind: "bundled",
      label: "Three.js + Vite + TypeScript",
      skill: "use-threejs",
      template: "threejs",
    },
  ],
  [
    "react-r3f",
    {
      kind: "bundled",
      label: "React Three Fiber + drei + Vite + TypeScript",
      skill: "use-threejs",
      template: "react-r3f",
    },
  ],
  [
    "none",
    {
      kind: "bundled",
      label: "minimal Vite + TypeScript canvas",
      skill: "make-game",
      template: "none",
    },
  ],
]);

const ENGINE_IDS = [...ENGINES.keys()];

const newArgs = {
  engine: {
    default: "phaser",
    description: `Engine preset: ${ENGINE_IDS.join(", ")} (default: phaser).`,
    type: "string",
  },
  force: {
    default: false,
    description: "Overwrite an existing target directory.",
    type: "boolean",
  },
  here: {
    default: false,
    description: "Write into the current directory instead of creating <slug>/.",
    type: "boolean",
  },
  slug: {
    description: "Lowercase, hyphenated slug — used as the directory name and deploy subdomain.",
    required: true,
    type: "positional",
  },
  template: {
    description:
      "Fetch a third-party template from GitHub instead of a bundled preset: owner/repo, owner/repo/sub/dir, either with #branch, #tag or #commit. Needs network; not maintained by Vibedgames.",
    type: "string",
  },
} as const;

const cleanTemplateArtifacts = (target: string) => {
  for (const f of ["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "bun.lock"]) {
    const p = path.resolve(target, f);

    if (existsSync(p)) {
      rmSync(p);
    }
  }

  const gh = path.resolve(target, ".github");

  if (existsSync(gh)) {
    rmSync(gh, { recursive: true });
  }
};

const ensureViteConfig = (target: string) => {
  const hasConfig =
    ["vite.config.ts", "vite.config.js", "vite.config.mjs"].some((f) =>
      existsSync(path.resolve(target, f)),
    ) || existsSync(path.resolve(target, "vite"));

  if (hasConfig) {
    return;
  }

  writeFileSync(
    path.resolve(target, "vite.config.ts"),
    `import { defineConfig } from "vite";\n\nexport default defineConfig({\n  base: "./",\n});\n`,
  );
};

const ensureTypecheckScript = (target: string) => {
  const pkgPath = path.resolve(target, "package.json");

  if (!existsSync(pkgPath)) {
    return;
  }

  try {
    const pkg: JsonValue = parseJson(readFileSync(pkgPath, "utf-8"));

    if (!isJsonObject(pkg)) {
      return;
    }

    const scripts: JsonObject = isJsonObject(pkg.scripts) ? pkg.scripts : {};

    if (isJsonString(scripts.typecheck)) {
      return;
    }

    scripts.typecheck = "tsc --noEmit";
    pkg.scripts = scripts;
    writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  } catch (error) {
    consola.warn(`Left package.json without a typecheck script: ${String(error)}`);
  }
};

const rewritePackageName = (target: string, slug: string) => {
  const pkgPath = path.resolve(target, "package.json");

  if (!existsSync(pkgPath)) {
    return;
  }

  try {
    const raw = readFileSync(pkgPath, "utf-8");
    const pkg: JsonValue = parseJson(raw);

    if (!isJsonObject(pkg)) {
      throw new Error("package.json is not a JSON object");
    }

    pkg.name = slug;
    delete pkg.repository;
    delete pkg.bugs;
    delete pkg.homepage;
    writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  } catch (error) {
    consola.warn(
      `Could not rewrite package.json name to ${slug}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
};

const writeVibedgamesJson = (target: string, slug: string) => {
  writeFileSync(
    path.resolve(target, "vibedgames.json"),
    `${JSON.stringify({ name: slug.replaceAll("-", " "), slug }, null, 2)}\n`,
  );
};

const skillHint = (preset: EnginePreset) =>
  `Read the \`${preset.skill}\` skill through the Vibedgames plugin, MCP or \`vg skills ${preset.skill}\`.`;

const writeReadme = (target: string, slug: string, preset: EnginePreset) => {
  const readmePath = path.resolve(target, "README.md");

  const footer = [
    "",
    "",
    "---",
    "",
    "## Vibedgames",
    "",
    `This project uses ${preset.label}.`,
    "",
    "```sh",
    "npm install",
    "npm run dev      # stop with Ctrl+C before building",
    "npm run build",
    "```",
    "",
    ...(preset.kind === "bundled"
      ? [
          "Run `npm run preview` after the build. Open its URL, try the controls and check for browser errors.",
          "",
        ]
      : []),
    "```sh",
    "# To publish, sign in with vg login or set VG_TOKEN",
    `vg deploy ./dist # ships to ${slug}.vibedgames.com`,
    "```",
    "",
    skillHint(preset),
    "",
  ].join("\n");

  if (existsSync(readmePath)) {
    const existing = readFileSync(readmePath, "utf-8");

    if (existing.includes("## Vibedgames")) {
      return;
    }

    writeFileSync(readmePath, existing.replace(/\s*$/u, "") + footer);

    return;
  }

  writeFileSync(readmePath, `# ${slug}${footer}`);
};

export const newCommand = defineCommand({
  args: newArgs,
  meta: {
    description:
      "Scaffold a new browser game from a template bundled with the CLI (phaser, threejs, react-r3f, none). Works offline.",
    name: "new",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, newArgs);

    const slug = args.slug.trim().toLowerCase();

    if (!SLUG_RE.test(slug)) {
      consola.error(
        `Invalid slug: ${args.slug}\n  Use lowercase letters, digits, and hyphens (e.g. "asteroid-belt").`,
      );
      process.exit(1);
    }

    let template: TemplateSpec | undefined;

    try {
      template =
        args.template !== undefined && args.template !== ""
          ? parseTemplateSpec(args.template)
          : undefined;
    } catch (error) {
      consola.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }

    const preset: EnginePreset | undefined = template
      ? { kind: "remote", label: `custom: ${args.template}`, skill: "make-game", template }
      : ENGINES.get(args.engine);

    if (!preset) {
      consola.error(`Unknown engine: ${args.engine}. Use one of: ${ENGINE_IDS.join(", ")}.`);
      process.exit(1);
    }

    const target = args.here ? process.cwd() : path.resolve(process.cwd(), slug);

    if (!args.here) {
      if (existsSync(target) && !args.force) {
        consola.error(
          `Directory ${target} already exists. Pass --force to overwrite, or pick a different slug.`,
        );
        process.exit(1);
      }

      mkdirSync(target, { recursive: true });
    }

    consola.start(`Scaffolding ${slug} with ${preset.label}`);

    if (preset.kind === "bundled") {
      for (const file of copyTemplate(preset.template, target, slug, args.force)) {
        consola.warn(`Kept the existing ${file} (pass --force to overwrite it).`);
      }
    } else {
      try {
        await fetchTemplate(preset.template, target, args.force);
      } catch (error) {
        consola.error(
          `Failed to fetch template ${args.template}: ${error instanceof Error ? error.message : String(error)}\n  ` +
            `Check your network connection, or drop --template to use a bundled engine preset.`,
        );
        process.exit(1);
      }

      cleanTemplateArtifacts(target);
      ensureViteConfig(target);
      ensureTypecheckScript(target);
    }

    rewritePackageName(target, slug);
    writeVibedgamesJson(target, slug);
    writeReadme(target, slug, preset);

    consola.success(`Scaffolded ${slug} in ${target}`);
    consola.log("");
    consola.info("Next steps:");
    consola.log(`  cd ${args.here ? "." : slug}`);
    consola.log("  npm install");
    consola.log("  npm run dev  # stop with Ctrl+C before building");
    consola.log("  npm run build");

    if (preset.kind === "bundled") {
      consola.log("  npm run preview  # test the controls, then stop with Ctrl+C");
    }

    consola.log("  # To publish, use vg login or set VG_TOKEN, then vg deploy ./dist");
    consola.log("");
    consola.log(skillHint(preset));
  },
});
