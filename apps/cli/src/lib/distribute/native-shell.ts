import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

import { ASSETS_DIR } from "../package-root.ts";
import { androidFiles } from "./android-shell.ts";
import type { DistributeProject, NativeConfig } from "./config.ts";
import { iosFiles, setXcodeBuildSettings } from "./ios-shell.ts";
import { readPngSize } from "./png.ts";

export const PLATFORMS = ["ios", "android"] as const;

export type Platform = (typeof PLATFORMS)[number];

export interface ShellInput {
  project: DistributeProject;
  native: NativeConfig;
  /** The built game, a folder inside the project. */
  buildDir: string;
  platform: Platform;
  say: (message: string) => void;
}

const template = (file: string) => readFileSync(path.join(ASSETS_DIR, "native", file), "utf-8");
const iconSize = 1024;

const makeIcon = ({ project, native, platform }: ShellInput) => {
  const file = native.icon === null ? null : path.resolve(project.root, native.icon);

  if (file !== null) {
    if (!existsSync(file)) {
      throw new Error(`distribute.icon points at ${native.icon}, which does not exist.`);
    }

    const size = readPngSize(file);

    if (!size || size.width !== size.height || size.width < iconSize || size.width > 8192) {
      throw new Error(`${native.icon} must be a square PNG of 1024 to 8192px.`);
    }
  }

  const source = file === null ? null : PNG.sync.read(readFileSync(file));
  const width = platform === "ios" ? iconSize : 432;
  const output = new PNG({ height: width, width });
  const background = Buffer.from(native.backgroundColor.slice(1), "hex");

  for (let y = 0; y < width; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const target = (y * width + x) * 4;

      if (!source) {
        output.data.writeUInt32BE(0x77_77_77_ff, target);
        continue;
      }

      const pixel =
        (Math.floor((y * source.width) / width) * source.width +
          Math.floor((x * source.width) / width)) *
        4;

      const alpha = source.data.readUInt8(pixel + 3) / 255;

      for (let channel = 0; channel < 3; channel += 1) {
        output.data[target + channel] = Math.round(
          source.data.readUInt8(pixel + channel) * alpha +
            background.readUInt8(channel) * (1 - alpha),
        );
      }

      output.data[target + 3] = 255;
    }
  }

  return PNG.sync.write(output, { colorType: 2 });
};

const rejectLink = (file: string) => {
  if (lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() === true) {
    throw new Error(`Cannot package a symbolic link: ${file}`);
  }
};

export const prepareShell = (input: ShellInput) => {
  const { project, native, platform, buildDir, say } = input;
  const ios = platform === "ios";
  const root = path.join(project.root, platform);
  const marker = path.join(root, ".vg-native");
  rejectLink(root);
  rejectLink(marker);

  if (existsSync(root)) {
    if (!existsSync(marker)) {
      throw new Error(
        `${platform}/ is an existing native project. Back it up and move it aside before generating a new project.`,
      );
    }

    if (readFileSync(marker, "utf-8").trim() !== native.appId) {
      throw new Error(
        `${platform}/ was created with a different appId. Restore the original appId or move the project aside.`,
      );
    }
  }

  if (
    path.resolve(buildDir) === path.resolve(project.root) ||
    !existsSync(path.join(buildDir, "index.html"))
  ) {
    throw new Error("The game must sit in its own folder (dist/, build/ or out/) with index.html.");
  }

  if (ios && native.appId.includes("_")) {
    throw new Error("Apple bundle IDs cannot contain underscores.");
  }

  const icon = makeIcon(input);
  const pbx = "App/App.xcodeproj/project.pbxproj";

  const files = ios
    ? iosFiles(native, project.name, template("game.swift"), template("project.pbxproj"), icon)
    : androidFiles(native, project.name, template("main-activity.kt"), icon);

  const game = ios ? "App/App/game" : "app/src/main/assets/game";

  for (const relative of [...Object.keys(files), game]) {
    let dir = root;

    for (const part of relative.split("/")) {
      dir = path.join(dir, part);
      rejectLink(dir);
    }
  }

  if (ios && existsSync(path.join(root, pbx))) {
    Object.assign(files, {
      [pbx]: setXcodeBuildSettings(readFileSync(path.join(root, pbx), "utf-8"), native),
    });
  }

  say(`Bundling the game for ${platform}`);
  const staging = mkdtempSync(path.join(project.root, ".vg-native-"));

  try {
    cpSync(buildDir, path.join(staging, "game"), {
      recursive: true,
      filter: (file) => {
        rejectLink(file);

        return true;
      },
    });
    mkdirSync(root, { recursive: true });
    writeFileSync(marker, `${native.appId}\n`);

    for (const [relative, contents] of Object.entries(files)) {
      const file = path.join(root, relative);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, contents);
    }

    const destination = path.join(root, game);
    mkdirSync(path.dirname(destination), { recursive: true });

    if (existsSync(destination)) {
      renameSync(destination, path.join(staging, "previous"));
    }

    renameSync(path.join(staging, "game"), destination);
  } finally {
    rmSync(staging, { force: true, recursive: true });
  }

  return { icon: native.icon !== null, project: ios ? "ios/App/App.xcodeproj" : "android" };
};
