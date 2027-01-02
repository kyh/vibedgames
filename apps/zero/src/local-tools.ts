import { existsSync } from "node:fs";

import { inheritedEnv } from "./env.ts";
import { path } from "./node-path.ts";

const MAC_BLENDER = "/Applications/Blender.app/Contents/MacOS/Blender";

const LOCAL_TOOLS = {
  blender: {
    missing:
      "Blender is not installed, so nothing here can model, bake or render in it: build 3D shapes in the game's code.",
    use: "models, rigs, bakes and renders for free, with no account. Run your own Python with `blender --background --factory-startup --python <script.py>`, save the .blend beside the script, render previews and look at them, and export GLB",
  },
  ffmpeg: { missing: "", use: "cuts, converts, levels and measures audio and video" },
  magick: { missing: "", use: "edits, crops and compares pictures" },
  uv: { missing: "", use: "runs Python with any package, without installing it for the user" },
};

const find = (name: string) => {
  const onPath = (inheritedEnv().PATH ?? "")
    .split(path.delimiter)
    .filter((dir) => dir !== "")
    .map((dir) => path.join(dir, name))
    .find((file) => existsSync(file));

  return onPath ?? (name === "blender" && existsSync(MAC_BLENDER) ? MAC_BLENDER : null);
};

const VG = `\`vg\` is the studio's toolbox. Before you write or make something yourself, use its command, and run \`vg <command> --help\` for how:
  - \`vg new <slug> --engine threejs --here\` (or \`phaser\`) starts a project in your working directory.
  - \`vg references search "<the moment>"\` finds finished effects, models and recordings of games. Do it before you build an effect or tune a hit, a jump or a camera, and open the best one with \`vg references get <id>\`: a search alone gives you nothing to copy.
  - \`vg generate image|sound|music|speech|3d\` makes assets.
  - \`vg asset\` slices, packs, optimizes, inspects and compares them, and \`vg asset audio-master\` levels every sound.
  - \`vg blender\` models, rigs, bakes and renders.
  - \`vg playtest\` fails a blank or broken build at once, then lets a model play it. \`vg playtest open\`, \`click\` and \`screenshot\` drive the browser by hand.`;

/** What an agent is told about the programs on this computer and the Vibedgames account. */
export const toolsBrief = (signedIn: boolean) => {
  const lines = Object.entries(LOCAL_TOOLS).map(([name, { missing, use }]) => {
    const file = find(name);

    return file === null ? missing : `\`${name}\` (${file}): ${use}.`;
  });

  const account = signedIn
    ? ""
    : "`vg` is signed out, so what costs credit is refused: `vg generate` and the cloud scenes of `vg blender`. Don't try them and don't lower the bar. Make pictures and textures with your own image tool, 3D in Blender or in code, and sound from public-domain (CC0) recordings or rendered offline. Everything else in `vg` works without an account, `vg blender` on a local file too, except the run of `vg playtest` where a model plays; its browser steps (`open`, `click`, `screenshot`) work.";

  const list = [VG, account, ...lines]
    .flatMap((line) => (line === "" ? [] : [`- ${line}`]))
    .join("\n");

  return `This computer has these tools, so use them:\n${list}`;
};
