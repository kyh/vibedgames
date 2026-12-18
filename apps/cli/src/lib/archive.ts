import { parseJson } from "@repo/contract/json";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import ignore from "ignore";
import { create as tarCreate, extract as tarExtract } from "tar";

import { isJsonObject, isJsonString } from "./types.ts";
import type { JsonObject, JsonValue } from "./types.ts";

const HARD_EXCLUDES = [
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".turbo",
  ".cache",
  ".vercel",
  ".wrangler",
  "coverage",
  ".DS_Store",
  "*.log",
  // WARNING: secrets below must never ship in an archive.
  ".env",
  ".env.*",
  "*.pem",
  "*.key",
  "*.p12",
  "*.pfx",
  "id_rsa",
  "id_dsa",
  "id_ecdsa",
  "id_ed25519",
  ".npmrc",
  ".git-credentials",
  "*.tgz",
  "*.tar.gz",
];

const buildIgnorer: (root: string) => (rel: string) => boolean = (root) => {
  const hard = ignore().add(HARD_EXCLUDES);
  const user = ignore();

  for (const name of [".gitignore", ".vibedgamesignore"]) {
    const p = path.join(root, name);

    if (existsSync(p)) {
      user.add(readFileSync(p, "utf-8"));
    }
  }

  return (rel) => hard.ignores(rel) || user.ignores(rel);
};

const collectFiles = (root: string, ignored: (rel: string) => boolean) => {
  const out: string[] = [];

  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(root, abs).split(path.sep).join("/");

      if (!rel) {
        continue;
      }

      if (entry.isDirectory()) {
        if (ignored(`${rel}/`) || ignored(rel)) {
          continue;
        }

        walk(abs);
      } else if (entry.isFile()) {
        if (ignored(rel)) {
          continue;
        }

        out.push(rel);
      }
    }
  };

  walk(root);

  return out.toSorted();
};

const readManifest = (file: string) => {
  try {
    const pkg: JsonValue = parseJson(readFileSync(file, "utf-8"));

    return isJsonObject(pkg) ? pkg : null;
  } catch {
    return null;
  }
};

const findInstalled = (from: string, name: string) => {
  let dir = from;

  while (true) {
    const pkgDir = path.join(dir, "node_modules", name);
    const manifestPath = path.join(pkgDir, "package.json");
    const manifest = existsSync(manifestPath) ? readManifest(manifestPath) : null;

    if (manifest !== null) {
      return { dir: realpathSync(pkgDir), manifest };
    }

    const parent = path.dirname(dir);

    if (parent === dir) {
      return null;
    }

    dir = parent;
  }
};

const resolveRange = (manifest: JsonObject, spec: string) => {
  const v = manifest.version;

  if (!isJsonString(v) || v === "") {
    return null;
  }

  const range = spec.startsWith("workspace:") ? spec.slice("workspace:".length) : "^";

  if (/\d/u.test(range)) {
    return range;
  }

  if (range === "~") {
    return `~${v}`;
  }

  if (range === "*") {
    return v;
  }

  return `^${v}`;
};

const DEP_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];

const VENDOR_DIR = "vendor";

interface SourcePlan {
  diskPathByArchivePath: Map<string, string>;
  manifestTextByArchivePath: Map<string, string>;
  slotByVendoredDir: Map<string, string>;
}

const archivePaths = (plan: SourcePlan) =>
  [
    ...new Set([...plan.diskPathByArchivePath.keys(), ...plan.manifestTextByArchivePath.keys()]),
  ].toSorted();

const manifestText = (manifest: JsonObject) => `${JSON.stringify(manifest, null, 2)}\n`;

const fileSpec = (fromSlot: string, toSlot: string) => {
  const rel = path.posix.relative(fromSlot, toSlot);

  return `file:${rel.startsWith(".") ? rel : `./${rel}`}`;
};

const vendorPackage = (
  pkg: { dir: string; manifest: JsonObject },
  name: string,
  plan: SourcePlan,
) => {
  const existing = plan.slotByVendoredDir.get(pkg.dir);

  if (existing !== undefined) {
    return existing;
  }

  const slot = `${VENDOR_DIR}/${name.split("/").at(-1) ?? name}`;

  if (archivePaths(plan).some((p) => p.startsWith(`${slot}/`))) {
    throw new Error(`Cannot vendor ${name}: "${slot}" already exists in the archive.`);
  }

  plan.slotByVendoredDir.set(pkg.dir, slot);

  for (const rel of collectFiles(pkg.dir, buildIgnorer(pkg.dir))) {
    if (rel !== "package.json") {
      plan.diskPathByArchivePath.set(`${slot}/${rel}`, path.join(pkg.dir, rel));
    }
  }

  const manifest = { ...pkg.manifest };
  delete manifest.devDependencies;
  delete manifest.scripts;
  rewriteDependencies(pkg.dir, manifest, slot, plan);
  plan.manifestTextByArchivePath.set(`${slot}/package.json`, manifestText(manifest));

  return slot;
};

const rewriteDependencies = (dir: string, manifest: JsonObject, slot: string, plan: SourcePlan) => {
  let changed = false;

  for (const field of DEP_FIELDS) {
    const deps = manifest[field];

    if (!isJsonObject(deps)) {
      continue;
    }

    for (const [name, spec] of Object.entries(deps)) {
      if (!isJsonString(spec) || !(spec.startsWith("workspace:") || spec.startsWith("catalog:"))) {
        continue;
      }

      const installed = findInstalled(dir, name);

      if (installed === null) {
        continue;
      }

      const resolved =
        spec.startsWith("workspace:") && installed.manifest.private === true
          ? fileSpec(slot, vendorPackage(installed, name, plan))
          : resolveRange(installed.manifest, spec);

      if (resolved !== null && resolved !== spec) {
        deps[name] = resolved;
        changed = true;
      }
    }
  }

  return changed;
};

/**
 * Create a gzipped tar of `root`'s source (respecting .gitignore +
 * HARD_EXCLUDES) at a temp path, installable outside its monorepo:
 * `workspace:` and `catalog:` specs become the installed versions, and a
 * private workspace package, which no registry serves, is copied into
 * `vendor/<name>/` and depended on as `file:`. Returns the archive path, its
 * sha256, byte size, and the list of included files.
 */
export const packSource = async (root: string, tmpDir: string) => {
  const rootFiles = collectFiles(root, buildIgnorer(root));

  if (rootFiles.length === 0) {
    throw new Error("No source files to archive (everything was ignored?).");
  }

  mkdirSync(tmpDir, { recursive: true });

  const plan: SourcePlan = {
    diskPathByArchivePath: new Map(rootFiles.map((f) => [f, path.join(root, f)])),
    manifestTextByArchivePath: new Map(),
    slotByVendoredDir: new Map(),
  };

  const manifest = rootFiles.includes("package.json")
    ? readManifest(path.join(root, "package.json"))
    : null;

  if (manifest !== null && rewriteDependencies(root, manifest, "", plan)) {
    plan.manifestTextByArchivePath.set("package.json", manifestText(manifest));
  }

  const files = archivePaths(plan);

  const stage =
    plan.manifestTextByArchivePath.size > 0 ? mkdtempSync(path.join(tmpDir, "stage-")) : null;

  if (stage !== null) {
    for (const [rel, from] of plan.diskPathByArchivePath) {
      mkdirSync(path.dirname(path.join(stage, rel)), { recursive: true });
      copyFileSync(from, path.join(stage, rel));
    }

    for (const [rel, text] of plan.manifestTextByArchivePath) {
      mkdirSync(path.dirname(path.join(stage, rel)), { recursive: true });
      writeFileSync(path.join(stage, rel), text);
    }
  }

  const tarball = path.join(tmpDir, `vg-source-${process.pid}-${files.length}.tgz`);

  try {
    await tarCreate({ cwd: stage ?? root, file: tarball, gzip: true, portable: true }, files);
  } finally {
    if (stage !== null) {
      rmSync(stage, { force: true, recursive: true });
    }
  }

  const buf = readFileSync(tarball);

  let largest = { bytes: 0, path: "" };

  for (const [rel, from] of plan.diskPathByArchivePath) {
    const { size } = statSync(from);

    if (size > largest.bytes) {
      largest = { bytes: size, path: rel };
    }
  }

  return {
    bytes: statSync(tarball).size,
    files,
    largest,
    path: tarball,
    sha256: createHash("sha256").update(buf).digest("hex"),
  };
};

/**
 * A deploy bundle: the build's files as a gzipped tar at a temp path, rooted
 * at `dir` so `index.html` sits at the top, as `games.deploy` unpacks it.
 */
export const packBuild = async (dir: string, files: string[], tmpDir: string) => {
  mkdirSync(tmpDir, { recursive: true });
  const tarball = path.join(tmpDir, `vg-build-${process.pid}-${files.length}.tgz`);
  await tarCreate({ cwd: dir, file: tarball, gzip: true, portable: true }, files);

  return { bytes: statSync(tarball).size, path: tarball };
};

/** Extract a gzipped tar into `destDir` (created if needed). tar strips
 *  leading slashes and rejects `..` paths, so extraction stays inside dest. */
export const extractSource = async (archivePath: string, destDir: string) => {
  mkdirSync(destDir, { recursive: true });
  await tarExtract({ cwd: destDir, file: archivePath });
};
