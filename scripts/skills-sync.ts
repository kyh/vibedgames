import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import path from "node:path";
import { checkSkillRefs, reportSkillRefs } from "./check-skill-refs.ts";
import { checkSkillPattern } from "./check-skill-pattern.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const SKILLS = path.join(ROOT, "skills");
const SKILLS_DIR = path.join(ROOT, ".claude/skills");

console.log("→ syncing .claude/skills/ with skills/");

mkdirSync(SKILLS_DIR, { recursive: true });

const expected = new Map<string, string>();

for (const entry of readdirSync(SKILLS, { withFileTypes: true })) {
  if (entry.isDirectory()) {
    expected.set(entry.name, path.join(SKILLS, entry.name));
  }
}

for (const name of readdirSync(SKILLS_DIR)) {
  const entry = path.join(SKILLS_DIR, name);

  if (!lstatSync(entry).isSymbolicLink()) {
    continue;
  }

  const target = readlinkSync(entry);
  const absTarget = path.resolve(SKILLS_DIR, target);
  const managed = absTarget.startsWith(`${SKILLS}/`) || !existsSync(entry);

  if (!managed) {
    continue;
  }

  if (!expected.has(name) || expected.get(name) !== absTarget) {
    rmSync(entry);
    console.log(`  removed stale ${name}`);
  }
}

let linked = 0;

for (const [skill, src] of expected) {
  const dest = path.join(SKILLS_DIR, skill);
  const stat = lstatSync(dest, { throwIfNoEntry: false });

  if (stat) {
    if (stat.isSymbolicLink()) {
      rmSync(dest);
    } else {
      console.log(
        `  skip ${skill} (non-symlink already exists; remove manually if you want to replace)`,
      );
      continue;
    }
  }

  symlinkSync(path.relative(SKILLS_DIR, src), dest);
  linked += 1;
}

console.log(`  ${linked} skills linked`);

console.log();

const refs = checkSkillRefs(ROOT);

refs.issues.push(...checkSkillPattern(ROOT));

if (!reportSkillRefs(refs, ROOT)) {
  process.exitCode = 1;
}
