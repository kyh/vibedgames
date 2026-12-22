import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";

import type { RecipeTool } from "@repo/contract/asset/recipe-schema";
import { agentBrowserOverride, blenderPath, renderModules, searchPath, vgCli } from "./env.ts";

/** Where each program a recipe calls lives; absent when it is not installed. */
export interface Tools {
  /** The agent-browser binary `vg playtest` drives the game with. */
  agentBrowser?: string;
  blender?: string;
  ffmpeg?: string;
  ffprobe?: string;
  gltfTransform?: string;
  ktx?: string;
  tar?: string;
  /** A folder `vite`, `playwright` (with its Chromium) and `three` resolve from, for `render-model`. */
  renderModules?: string;
  /** The `vg` CLI's entry script, which the `tool` recipe runs `asset <tool>` with. */
  vg?: string;
}

const EXTENSIONS = process.platform === "win32" ? [".exe", ".cmd", ""] : [""];

const isFile = (file: string) => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

const isProgram = (file: string) => {
  try {
    accessSync(file, constants.X_OK);

    return isFile(file);
  } catch {
    return false;
  }
};

/** Finds a program on PATH, as a shell would. */
export const which = (name: string) =>
  searchPath()
    .split(path.delimiter)
    .filter(Boolean)
    .flatMap((dir) => EXTENSIONS.map((ext) => path.join(dir, name + ext)))
    .find(isProgram);

const BLENDER_APPS = [
  "/Applications/Blender.app/Contents/MacOS/Blender",
  "C:\\Program Files\\Blender Foundation\\Blender\\blender.exe",
];

const findBlender = () => {
  const configured = blenderPath();

  return configured !== undefined && isFile(configured)
    ? configured
    : (which("blender") ?? BLENDER_APPS.find(isFile));
};

/** The programs installed on this machine that recipes can use. */
export const findTools: () => Tools = () => ({
  agentBrowser: agentBrowserOverride() ?? which("agent-browser"),
  blender: findBlender(),
  ffmpeg: which("ffmpeg"),
  ffprobe: which("ffprobe"),
  gltfTransform: which("gltf-transform"),
  ktx: which("toktx"),
  renderModules: renderModules(),
  tar: which("tar"),
  vg: vgCli(),
});

/** Whether every tool a recipe needs is on this machine. */
export const hasTools = (tools: Tools, needs: readonly RecipeTool[]) =>
  needs.every((tool) => {
    switch (tool) {
      case "agent-browser": {
        return tools.agentBrowser !== undefined;
      }

      case "blender": {
        return tools.blender !== undefined;
      }

      case "browser": {
        return tools.renderModules !== undefined;
      }

      case "ffmpeg": {
        return tools.ffmpeg !== undefined && tools.ffprobe !== undefined;
      }

      case "gltf-transform": {
        return tools.gltfTransform !== undefined;
      }

      case "ktx": {
        return tools.ktx !== undefined;
      }

      case "vg": {
        return tools.vg !== undefined;
      }

      default: {
        return false;
      }
    }
  });
