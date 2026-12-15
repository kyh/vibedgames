import assert from "node:assert/strict";
import {
  accessSync,
  constants,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { afterEach, test } from "node:test";

import { create as tarCreate } from "tar";

import {
  discoverSkills,
  fetchSkillsSource,
  findInstall,
  installSkills,
  parseAgents,
  readManifest,
  readSkillReference,
  SUPPORTED_AGENTS,
} from "../skills-install.ts";
import type { InstallTarget } from "../skills-install.ts";
import { makeCleanups, makeTestServer, makeTmpDir } from "../../../test/_helpers.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

const makeSource = (names: string[]) => {
  const root = makeTmpDir(cleanups, "vg-skills-src-");

  for (const name of names) {
    const dir = path.join(root, name);
    mkdirSync(path.join(dir, "scripts"), { recursive: true });
    writeFileSync(path.join(dir, "SKILL.md"), `---\nname: ${name}\ndescription: test\n---\n`);
    writeFileSync(path.join(dir, "scripts", "run.mjs"), "#!/usr/bin/env node\n", { mode: 0o755 });
  }

  return { origin: root, root };
};

const projectTarget = () =>
  ({
    cwd: makeTmpDir(cleanups, "vg-project-"),
    env: {},
    home: makeTmpDir(cleanups, "vg-home-"),
    scope: "project",
  }) satisfies InstallTarget;

test("installs one copy per skill and links it for Claude Code", () => {
  const target = projectTarget();

  const report = installSkills(makeSource(["deploy", "phaser"]), target, [
    "claude-code",
    "cursor",
    "codex",
  ]);

  assert.deepEqual(report.installed, ["deploy", "phaser"]);
  assert.deepEqual(report.removed, []);
  const canonical = path.join(target.cwd, ".agents", "skills", "deploy");
  assert.ok(statSync(path.join(canonical, "SKILL.md")).isFile());
  assert.doesNotThrow(() => {
    accessSync(path.join(canonical, "scripts", "run.mjs"), constants.X_OK);
  });

  const link = path.join(target.cwd, ".claude", "skills", "deploy");
  assert.ok(lstatSync(link).isSymbolicLink());
  assert.equal(readlinkSync(link), path.join("..", "..", ".agents", "skills", "deploy"));
  assert.equal(existsSync(path.join(target.cwd, ".cursor")), false);
  assert.equal(existsSync(path.join(target.cwd, ".codex")), false);

  assert.deepEqual(readManifest(target), {
    agents: ["claude-code", "cursor", "codex"],
    skills: ["deploy", "phaser"],
  });
});

test("a re-sync removes skills dropped upstream, links included", () => {
  const target = projectTarget();
  installSkills(makeSource(["deploy", "image-to-threejs"]), target, ["claude-code"]);
  const report = installSkills(makeSource(["deploy"]), target, ["claude-code"]);

  assert.deepEqual(report.removed, ["image-to-threejs"]);
  assert.equal(existsSync(path.join(target.cwd, ".agents", "skills", "image-to-threejs")), false);
  assert.throws(() => lstatSync(path.join(target.cwd, ".claude", "skills", "image-to-threejs")));
  assert.ok(existsSync(path.join(target.cwd, ".agents", "skills", "deploy", "SKILL.md")));
});

test("a re-sync removes a dropped skill's fallback copies, and only copies of it", () => {
  const target = projectTarget();
  installSkills(makeSource(["deploy", "image-to-threejs", "pixel-art"]), target, ["claude-code"]);
  const canonical = path.join(target.cwd, ".agents", "skills");
  const claude = path.join(target.cwd, ".claude", "skills");
  unlinkSync(path.join(claude, "image-to-threejs"));
  cpSync(path.join(canonical, "image-to-threejs"), path.join(claude, "image-to-threejs"), {
    recursive: true,
  });
  unlinkSync(path.join(claude, "pixel-art"));
  mkdirSync(path.join(claude, "pixel-art"));
  writeFileSync(path.join(claude, "pixel-art", "SKILL.md"), "---\nname: pixel-art\n---\nMine.\n");

  const report = installSkills(makeSource(["deploy"]), target, ["claude-code"]);

  assert.deepEqual(report.removed, ["image-to-threejs", "pixel-art"]);
  assert.equal(existsSync(path.join(claude, "image-to-threejs")), false);
  assert.match(readFileSync(path.join(claude, "pixel-art", "SKILL.md"), "utf-8"), /Mine/u);
});

test("--global installs under the home directory and honours CLAUDE_CONFIG_DIR", () => {
  const home = makeTmpDir(cleanups, "vg-home-");
  const claudeConfig = path.join(home, "claude-config");

  const target: InstallTarget = {
    cwd: makeTmpDir(cleanups, "vg-project-"),
    env: { CLAUDE_CONFIG_DIR: claudeConfig },
    home,
    scope: "global",
  };

  installSkills(makeSource(["deploy"]), target, ["claude-code", "codex"]);

  assert.ok(existsSync(path.join(home, ".agents", "skills", "deploy", "SKILL.md")));
  const link = path.join(claudeConfig, "skills", "deploy");
  assert.ok(lstatSync(link).isSymbolicLink());
  assert.match(readFileSync(path.join(link, "SKILL.md"), "utf-8"), /name: deploy/u);
  assert.equal(existsSync(path.join(target.cwd, ".agents")), false);
});

test("findInstall prefers the project, then home, else null", () => {
  const target = projectTarget();
  const base = { cwd: target.cwd, env: {}, home: target.home };
  assert.equal(findInstall(["project", "global"], base), null);

  installSkills(makeSource(["deploy"]), { ...base, scope: "global" }, ["codex"]);
  const global = findInstall(["project", "global"], base);
  assert.equal(global?.target.scope, "global");
  assert.deepEqual(global?.agents, ["codex"]);

  installSkills(makeSource(["deploy"]), target, ["windsurf"]);
  const project = findInstall(["project", "global"], base);
  assert.equal(project?.target.scope, "project");
  assert.deepEqual(project?.agents, ["windsurf"]);
  assert.equal(findInstall(["global"], base)?.target.scope, "global");
});

test("parseAgents accepts known ids and * and names the unknown ones", () => {
  assert.deepEqual(parseAgents("claude-code, Cursor,codex,codex"), [
    "claude-code",
    "cursor",
    "codex",
  ]);
  assert.deepEqual(parseAgents("*"), SUPPORTED_AGENTS);
  assert.throws(() => parseAgents("claude-code,nope"), /Unknown agent: nope/u);
});

test("discoverSkills keeps only well-named skill dirs with a SKILL.md", () => {
  const source = makeSource(["deploy"]);
  mkdirSync(path.join(source.root, "no-skill-md"));
  mkdirSync(path.join(source.root, "Bad_Name"));
  writeFileSync(path.join(source.root, "Bad_Name", "SKILL.md"), "");
  assert.deepEqual(
    discoverSkills(source.root).map((skill) => skill.name),
    ["deploy"],
  );
});

const sha256 = (bytes: Buffer) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

const serveIndex = async (files: Map<string, Buffer>, entries: (port: number) => unknown[]) => {
  let index = Buffer.from("");

  const port = await makeTestServer(cleanups, (req, res) => {
    const body =
      req.url === "/.well-known/agent-skills/index.json" ? index : files.get(req.url ?? "");

    res.writeHead(body ? 200 : 404);
    res.end(body);
  });

  index = Buffer.from(JSON.stringify({ skills: entries(port) }));

  return `http://127.0.0.1:${port}/.well-known/agent-skills/index.json`;
};

test("fetchSkillsSource installs from the discovery index, archives and SKILL.md alike", async () => {
  const source = makeSource(["deploy"]);
  const tarball = path.join(makeTmpDir(cleanups, "vg-tar-"), "deploy.tar.gz");
  await tarCreate(
    { cwd: path.join(source.root, "deploy"), file: tarball, gzip: true, portable: true },
    ["SKILL.md", "scripts"],
  );
  const archive = readFileSync(tarball);
  const skillMd = Buffer.from("---\nname: phaser\ndescription: test\n---\n");

  const files = new Map([
    ["/.well-known/agent-skills/deploy/skill.tar.gz", archive],
    ["/.well-known/agent-skills/phaser/SKILL.md", skillMd],
  ]);

  const indexUrl = await serveIndex(files, () => [
    { digest: sha256(archive), name: "deploy", type: "archive", url: "deploy/skill.tar.gz" },
    {
      digest: sha256(skillMd),
      name: "phaser",
      type: "skill-md",
      url: "/.well-known/agent-skills/phaser/SKILL.md",
    },
    { digest: "sha256:0", name: "later", type: "future-type", url: "later" },
  ]);

  assert.equal(
    await readSkillReference("deploy", "scripts/run.mjs", new URL(indexUrl)),
    "#!/usr/bin/env node\n",
  );
  await assert.rejects(readSkillReference("deploy", "../outside", new URL(indexUrl)), /No file/u);
  const fetched = await fetchSkillsSource({ VG_SKILLS_SOURCE: indexUrl });

  try {
    assert.deepEqual(
      discoverSkills(fetched.root).map((skill) => skill.name),
      ["deploy", "phaser"],
    );
    assert.ok(existsSync(path.join(fetched.root, "deploy", "scripts", "run.mjs")));
    assert.equal(fetched.origin, indexUrl);
  } finally {
    fetched.cleanup?.();
  }

  assert.equal(existsSync(fetched.root), false);
});

test("fetchSkillsSource refuses a download that misses its digest, and a missing index", async () => {
  const skillMd = Buffer.from("---\nname: phaser\ndescription: test\n---\n");

  const tampered = await serveIndex(new Map([["/phaser.md", skillMd]]), () => [
    { digest: sha256(Buffer.from("other")), name: "phaser", type: "skill-md", url: "/phaser.md" },
  ]);

  await assert.rejects(
    fetchSkillsSource({ VG_SKILLS_SOURCE: tampered }),
    /does not match its digest/u,
  );

  const missing = await makeTestServer(cleanups, (_req, res) => {
    res.writeHead(404);
    res.end();
  });

  await assert.rejects(
    fetchSkillsSource({ VG_SKILLS_SOURCE: `http://127.0.0.1:${missing}/index.json` }),
    /HTTP 404/u,
  );
});

test("fetchSkillsSource uses a local directory of skills from VG_SKILLS_SOURCE", async () => {
  const source = makeSource(["deploy"]);
  const local = await fetchSkillsSource({ VG_SKILLS_SOURCE: source.root });
  assert.equal(local.root, source.root);
  await assert.rejects(
    fetchSkillsSource({ VG_SKILLS_SOURCE: path.join(source.root, "nope") }),
    /not a directory of skills/u,
  );
});
