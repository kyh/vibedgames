import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const ROOT = path.resolve(import.meta.dirname, "..");
const CONTEXT = path.join(ROOT, "container");
const REFERENCES = path.join(ROOT, ".cache/images.json");

const IMAGES = ["blender", "browser", "tools"] as const;
const PUSH_TRIES = 3;
const BUILD_FLAGS = ["--load", "--platform", "linux/amd64", "--provenance=false"];

const credentials = z.object({
  account_id: z.string(),
  password: z.string(),
  registry_host: z.string(),
  username: z.string(),
});

const manifest = z.object({
  Descriptor: z.object({ digest: z.string().regex(/^sha256:[a-f0-9]{64}$/u) }),
});

const COPY = /^COPY\s+(?<args>.+)$/gmu;

/** The build context paths a Dockerfile copies in, which with its own text decide what it builds. */
export const copiedPaths = (dockerfile: string) =>
  [...dockerfile.matchAll(COPY)].flatMap((match) => {
    const words = (match.groups?.args ?? "").split(/\s+/u);

    return words.some((word) => word.startsWith("--from="))
      ? []
      : words.filter((word) => !word.startsWith("--")).slice(0, -1);
  });

const filesUnder: (target: string) => string[] = (target) =>
  statSync(target).isDirectory()
    ? readdirSync(target)
        .toSorted()
        .flatMap((entry) => filesUnder(path.join(target, entry)))
    : [target];

/** An image's tag: a hash of its Dockerfile and every file it copies, so the same input is the same tag. */
export const contentTag = (context: string, image: string) => {
  const dockerfile = readFileSync(path.join(context, `${image}.Dockerfile`), "utf-8");
  const hash = createHash("sha256").update(dockerfile);

  for (const file of copiedPaths(dockerfile).flatMap((entry) =>
    filesUnder(path.join(context, entry)),
  )) {
    const contents = readFileSync(file);
    hash.update(`\0${path.relative(context, file)}\0${contents.byteLength}\0`).update(contents);
  }

  return hash.digest("hex").slice(0, 32);
};

const docker = (args: string[], input?: string) => {
  execFileSync("docker", args, {
    cwd: CONTEXT,
    input,
    stdio: [input === undefined ? "ignore" : "pipe", "inherit", "inherit"],
  });
};

const pushedDigest = (reference: string) => {
  try {
    const answer = execFileSync("docker", ["manifest", "inspect", "-v", reference], {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    });

    return manifest.parse(JSON.parse(answer)).Descriptor.digest;
  } catch {
    return null;
  }
};

const push = (reference: string, tries = PUSH_TRIES) => {
  try {
    docker(["push", reference]);
  } catch (error) {
    if (tries <= 1) {
      throw error;
    }

    console.log(`Pushing ${reference} failed; trying again (the layers that arrived are kept).`);
    push(reference, tries - 1);
  }
};

const logIn = () => {
  const answer = execFileSync(
    "cf",
    "containers registries credentials generate registry.cloudflare.com --expiration-minutes 60 --permissions push --permissions pull".split(
      " ",
    ),
    { cwd: ROOT, encoding: "utf-8", stdio: ["ignore", "pipe", "inherit"] },
  );

  const login = credentials.parse(JSON.parse(answer));

  docker(
    ["login", "--username", login.username, "--password-stdin", login.registry_host],
    login.password,
  );

  return `${login.registry_host}/${login.account_id}`;
};

const publish = (registry: string, image: string) => {
  const repository = `${registry}/vibedgames-media-${image}`;
  const reference = `${repository}:${contentTag(CONTEXT, image)}`;
  const existing = pushedDigest(reference);

  if (existing !== null) {
    console.log(`${image}: unchanged, ${reference} is in the registry`);

    return `${repository}@${existing}`;
  }

  console.log(`${image}: building ${reference}`);
  docker(["build", ...BUILD_FLAGS, "--tag", reference, "--file", `${image}.Dockerfile`, "."]);
  push(reference);
  const digest = pushedDigest(reference);

  if (digest === null) {
    throw new Error(`${reference} was pushed, but the registry does not list it.`);
  }

  return `${repository}@${digest}`;
};

const main = () => {
  const registry = logIn();
  const references = Object.fromEntries(IMAGES.map((image) => [image, publish(registry, image)]));
  mkdirSync(path.dirname(REFERENCES), { recursive: true });
  writeFileSync(REFERENCES, `${JSON.stringify(references, null, 2)}\n`);
};

if (process.argv[1] === import.meta.filename) {
  main();
}
