import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { commandEnv } from "../../env.ts";
import type { CommandEnv } from "../../env.ts";
import { run } from "../run.ts";
import type { Platform } from "./native-shell.ts";

/** What this machine still lacks to build a platform's shell, each with its fix. */
export type Toolchain = { ready: true } | { ready: false; missing: string[] };

const STUDIO_JDK = "/Applications/Android Studio.app/Contents/jbr/Contents/Home";

const androidSdkDir = (env: CommandEnv) => {
  const candidates = [
    env.ANDROID_HOME,
    env.ANDROID_SDK_ROOT,
    path.join(homedir(), "Library/Android/sdk"),
    path.join(homedir(), "Android/Sdk"),
  ];

  return candidates.find((dir) => dir !== undefined && existsSync(dir)) ?? null;
};

const iosMissing = async () => {
  if (process.platform !== "darwin") {
    return ["An iOS build needs a Mac with Xcode; this machine can only prepare the project."];
  }

  const xcode = await run("xcodebuild", ["-version"]);

  return xcode.code === 0
    ? []
    : [
        "Xcode is not installed or not selected: install it, then `sudo xcode-select -s /Applications/Xcode.app`.",
      ];
};

const androidMissing: (env: CommandEnv) => Promise<string[]> = async (env) => {
  const missing: string[] = [];
  const compiler = env.JAVA_HOME === undefined ? "javac" : path.join(env.JAVA_HOME, "bin", "javac");
  const java = await run(compiler, ["-version"]);

  if (java.code !== 0) {
    missing.push(
      existsSync(STUDIO_JDK)
        ? `No JDK on PATH. Android Studio ships one: export JAVA_HOME="${STUDIO_JDK}"`
        : "No JDK: install JDK 21 (or Android Studio, which bundles one) and set JAVA_HOME.",
    );
  }

  const gradle = await run("gradle", ["--version"]);

  if (gradle.code !== 0 || !/Gradle 9\.[1-9]\d*\./u.test(gradle.output)) {
    missing.push("Install Gradle 9.1.0 to build the Android project on the command line.");
  }

  const sdk = androidSdkDir(env);

  if (sdk === null) {
    missing.push("No Android SDK: install Android Studio, or set ANDROID_HOME to an SDK.");
  } else if (env.ANDROID_HOME === undefined && env.ANDROID_SDK_ROOT === undefined) {
    missing.push(`Android SDK found but not exported: export ANDROID_HOME="${sdk}"`);
  }

  return missing;
};

export const checkToolchain: (platform: Platform, env?: CommandEnv) => Promise<Toolchain> = async (
  platform,
  env = commandEnv(),
) => {
  const missing = platform === "ios" ? await iosMissing() : await androidMissing(env);

  return missing.length === 0 ? { ready: true } : { missing, ready: false };
};
