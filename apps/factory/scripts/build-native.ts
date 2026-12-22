import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { z } from "zod";

import { PLATFORMS } from "./platforms.ts";
import { inheritedEnv } from "../src/env.ts";

const SCRIPTC_VERSION = "0.5.0";

const TARGETS = PLATFORMS;

type Platform = keyof typeof TARGETS;

const isPlatform = (value: string): value is Platform => Object.hasOwn(TARGETS, value);

const packageRoot = path.resolve(import.meta.dirname, "..");
const outRoot = path.join(packageRoot, "dist", "native");
const toolchain = path.join(packageRoot, ".cache", `scriptc-${SCRIPTC_VERSION}`);
const hostPlatform = `${process.platform}-${process.arch}`;

const { version } = z
  .object({ version: z.string() })
  .parse(JSON.parse(readFileSync(path.join(packageRoot, "package.json"), "utf-8")));

const args = process.argv.slice(2);
const host = args.includes("--host");
const named = args.filter((arg) => !arg.startsWith("--"));

const requested = named.length > 0 ? named : Object.keys(TARGETS);
const platforms = host ? [hostPlatform] : requested;

const unknown = platforms.filter((platform) => !isPlatform(platform));

if (unknown.length > 0) {
  console.error(`Unknown platform: ${unknown.join(", ")}. Use ${Object.keys(TARGETS).join(", ")}.`);
  process.exit(1);
}

const installToolchain = (packs: readonly string[]) => {
  const wanted = [
    `scriptc@${SCRIPTC_VERSION}`,
    ...packs.map((pack) => `@scriptc/runtime-${pack}@${SCRIPTC_VERSION}`),
  ];

  const missing = wanted.filter(
    (spec) =>
      !existsSync(path.join(toolchain, "node_modules", spec.slice(0, spec.lastIndexOf("@")))),
  );

  if (missing.length > 0) {
    mkdirSync(toolchain, { recursive: true });
    execFileSync(
      "npm",
      [
        "install",
        "--prefix",
        toolchain,
        "--no-save",
        "--no-package-lock",
        "--no-audit",
        "--no-fund",
        ...wanted,
      ],
      { stdio: "inherit" },
    );
  }
};

const stage = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "vg-factory-native-"));

  cpSync(path.join(packageRoot, "src"), path.join(dir, "src"), {
    filter: (source) => !source.endsWith(".test.ts"),
    recursive: true,
  });
  symlinkSync(path.join(packageRoot, "node_modules"), path.join(dir, "node_modules"), "dir");

  return dir;
};

const writePackage = (platform: Platform) => {
  const dir = path.join(outRoot, `factory-${platform}`);
  const [os, cpu] = platform.split("-");

  rmSync(dir, { force: true, recursive: true });
  mkdirSync(path.join(dir, "bin"), { recursive: true });
  cpSync(path.resolve(packageRoot, "../../games/README.md"), path.join(dir, "samples.md"));
  cpSync(path.join(packageRoot, "agents"), path.join(dir, "agents"), { recursive: true });
  writeFileSync(
    path.join(dir, "package.json"),
    `${JSON.stringify(
      {
        cpu: [cpu],
        description: `The Vibedgames factory, compiled for ${platform}`,
        files: ["bin", "agents", "samples.md"],
        name: `@vibedgames/factory-${platform}`,
        os: [os],
        publishConfig: { access: "public" },
        repository: {
          directory: "apps/factory",
          type: "git",
          url: "git+https://github.com/kyh/vibedgames.git",
        },
        version,
      },
      null,
      2,
    )}\n`,
  );

  return dir;
};

const typed = platforms.filter(isPlatform);

installToolchain(host ? [] : typed.map((platform) => TARGETS[platform].pack));

const scriptc = path.join(toolchain, "node_modules", ".bin", "scriptc");
const staged = stage();

try {
  for (const platform of typed) {
    const dir = writePackage(platform);

    const binary = path.join(
      dir,
      "bin",
      platform.startsWith("win32") ? "vg-factory.exe" : "vg-factory",
    );

    const target = TARGETS[platform];

    const env = host
      ? inheritedEnv()
      : {
          ...inheritedEnv(),
          SCRIPTC_RUNTIME_PACK: path.join(
            toolchain,
            "node_modules",
            "@scriptc",
            `runtime-${target.pack}`,
          ),
          SCRIPTC_TARGET: target.triple,
        };

    console.log(`Building ${platform}…`);
    execFileSync(
      scriptc,
      [
        "build",
        path.join(staged, "src", "index.ts"),
        "-o",
        binary,
        "--strip",
        "--no-keep-llvm",
        "--no-copy-warning",
        "--no-key-order-warning",
        "--no-dynamic-tier-warning",
      ],
      { env, stdio: ["ignore", "ignore", "inherit"] },
    );
    console.log(`  ${path.relative(packageRoot, binary)}`);
  }
} finally {
  rmSync(staged, { force: true, recursive: true });
}
