import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { consola } from "consola";
import { spawnSync } from "cross-spawn";
import { z } from "zod";

import { which } from "@repo/recipes/tools";

import { inheritedEnv, pythonChoice, shellHome } from "../../env.ts";
import { ASSETS_DIR, PACKAGE_ROOT } from "../../lib/package-root.ts";

const RESERVED = new Set(["dev", "lib", "proc", "sys"]);

// oxlint-disable-next-line typescript/no-deprecated -- the CLI runs no worker threads, so reading the umask cannot race
const UMASK = process.umask();

const exitCode = z.int().catch(1);

const pyodideDir = () => {
  const shipped = path.join(PACKAGE_ROOT, "dist", "pyodide");

  if (existsSync(path.join(shipped, "pyodide.asm.wasm"))) {
    return shipped;
  }

  return path.dirname(createRequire(import.meta.url).resolve("pyodide/package.json"));
};

const toVirtual = (hostPath: string) => {
  const resolved = path.resolve(hostPath);

  if (path.sep === "/") {
    return resolved;
  }

  const drive = /^(?<letter>[a-z]):/iu.exec(resolved)?.groups?.letter ?? "c";

  return `/${drive.toLowerCase()}${resolved.slice(2).replaceAll("\\", "/")}`;
};

const isWindows = path.sep === "\\";

const WINDOWS_PATH = /^(?<flag>--[\w-]+=)?(?<file>[a-z]:[\\/].*)$/iu;

const topOf = (virtual: string) => virtual.split("/")[1] ?? "";

const hostRoots = () =>
  readdirSync("/").flatMap((name) => {
    if (RESERVED.has(name)) {
      return [];
    }

    try {
      const real = realpathSync(path.join("/", name));
      const entry: [string, string] = [`/${name}`, real];

      return statSync(real).isDirectory() ? [entry] : [];
    } catch {
      return [];
    }
  });

const windowsFile = (arg: string) => WINDOWS_PATH.exec(arg)?.groups?.file;

const drives = (paths: readonly string[]) =>
  paths.map((hostPath) => {
    const resolved = path.resolve(hostPath);
    const entry: [string, string] = [`/${topOf(toVirtual(resolved))}`, resolved.slice(0, 3)];

    return entry;
  });

const mountsFor = (cwd: string, script: string, argv: readonly string[]) => {
  for (const hostPath of [cwd, script]) {
    const top = topOf(toVirtual(hostPath));

    if (top === "" || RESERVED.has(top)) {
      throw new Error(`${hostPath} sits under /${top}, which the bundled Python reserves.`);
    }
  }

  if (!isWindows) {
    return new Map(hostRoots());
  }

  const named = argv.flatMap((arg) => windowsFile(arg) ?? []);

  return new Map(drives([cwd, script, ...named]));
};

const toVirtualArg = (arg: string) => {
  const match = isWindows ? WINDOWS_PATH.exec(arg) : null;
  const file = match?.groups?.file;

  return file === undefined ? arg : `${match?.groups?.flag ?? ""}${toVirtual(file)}`;
};

const prelude = (argv: readonly string[]) => `
import json, os, runpy, sys, traceback
sys.argv = json.loads(${JSON.stringify(JSON.stringify(argv))})
sys.path.insert(0, os.path.dirname(sys.argv[0]))
sys.dont_write_bytecode = True
try:
    runpy.run_path(sys.argv[0], run_name="__main__")
    VG_CODE = 0
except SystemExit as exit:
    if exit.code is None:
        VG_CODE = 0
    elif isinstance(exit.code, int):
        VG_CODE = exit.code
    else:
        print(exit.code, file=sys.stderr)
        VG_CODE = 1
except BaseException:
    traceback.print_exc()
    VG_CODE = 1
finally:
    sys.stdout.flush()
    sys.stderr.flush()
VG_CODE
`;

const hasNodefs = (fs: unknown): fs is { filesystems: { NODEFS: Emscripten.FileSystemType } } =>
  typeof fs === "object" &&
  fs !== null &&
  "filesystems" in fs &&
  typeof fs.filesystems === "object" &&
  fs.filesystems !== null &&
  "NODEFS" in fs.filesystems;

const readStdin = () => {
  let consumed = false;

  return () => {
    if (consumed) {
      return null;
    }

    consumed = true;

    return process.stdin.isTTY ? null : readFileSync(0, "utf-8");
  };
};

const writeTo = (stream: NodeJS.WriteStream) => (bytes: Uint8Array) => {
  stream.write(bytes);

  return bytes.length;
};

const withoutUmask = (mode: number) =>
  // oxlint-disable-next-line no-bitwise -- file modes are permission bit fields
  mode & ~UMASK;

const runBundled = async (script: string, argv: readonly string[]) => {
  const { loadPyodide } = await import("pyodide");

  const pyodide = await loadPyodide({
    env: {
      HOME: toVirtual(shellHome() ?? process.cwd()),
      PYTHONDONTWRITEBYTECODE: "1",
    },
    indexURL: `${pyodideDir()}${path.sep}`,
    stdin: readStdin(),
  });

  pyodide.setStdout({ write: writeTo(process.stdout) });
  pyodide.setStderr({ write: writeTo(process.stderr) });

  if (!hasNodefs(pyodide.FS)) {
    throw new Error("the bundled Python has no NODEFS.");
  }

  const nodefs = pyodide.FS.filesystems.NODEFS;
  const open = pyodide.FS.open.bind(pyodide.FS);

  // WARNING: Emscripten's open chmods new files to the requested mode and ignores the umask.
  pyodide.FS.open = (...[file, flags, mode]: Parameters<typeof open>) =>
    open(file, flags, mode === undefined ? mode : withoutUmask(mode));

  const cwd = realpathSync(process.cwd());
  const real = realpathSync(script);

  for (const [virtual, host] of mountsFor(cwd, real, argv)) {
    pyodide.FS.mkdirTree(virtual);
    pyodide.FS.mount(nodefs, { root: host }, virtual);
  }

  pyodide.FS.chdir(toVirtual(cwd));

  try {
    const args = [toVirtual(real), ...argv.map(toVirtualArg)];

    return exitCode.parse(await pyodide.runPythonAsync(prelude(args)));
  } catch (error) {
    consola.error(error instanceof Error ? error.message : String(error));

    return 1;
  }
};

const runNative = (uv: string, script: string, argv: readonly string[]) => {
  const result = spawnSync(uv, ["run", "--python", "3.12", "--no-project", script, ...argv], {
    env: { ...inheritedEnv(), PYTHONDONTWRITEBYTECODE: "1" },
    stdio: "inherit",
  });

  return result.error === undefined || result.error === null ? (result.status ?? 1) : null;
};

const choosePython = () => {
  const forced = pythonChoice();

  if (forced === "bundled") {
    return null;
  }

  const uv = which("uv");

  if (uv === undefined) {
    if (forced === "uv") {
      consola.error("VG_PYTHON=uv but uv is not on PATH.");
      process.exit(1);
    }

    return null;
  }

  return uv;
};

/** A runner for one of the stdlib-only Python scripts the CLI ships in `assets/`. */
export const pythonScript = (file: string) => async (argv: readonly string[]) => {
  const script = path.join(ASSETS_DIR, file);
  const uv = choosePython();
  const native = uv === null ? null : runNative(uv, script, argv);

  process.exitCode = native ?? (await runBundled(script, argv));
};
