import type Phaser from "phaser";
import * as T from "three";
import { attackClipFrame, attackPose } from "../render/attack-pose.ts";
import type { AttackCue } from "../render/attack-pose.ts";

const metrics = new Map<string, [number, number]>([
  ["warrior", [130, 86]],
  ["archer", [132, 73]],
  ["pawn", [122, 53]],
  ["torch", [128, 74]],
  ["barrel", [96, 67]],
  ["tnt", [128, 61]],
  ["skull", [124, 67]],
  ["gnoll", [130, 70]],
  ["minotaur", [203, 118]],
]);

const sources = new WeakMap<Phaser.Textures.TextureSource, T.Texture>();

const sheetMap = (frame: Phaser.Textures.Frame) => {
  const { source } = frame;
  let sheet = sources.get(source);

  if (!sheet) {
    sheet = new T.Texture(source.image);
    sheet.colorSpace = T.SRGBColorSpace;
    sheet.magFilter = T.NearestFilter;
    sheet.minFilter = T.NearestFilter;
    sheet.generateMipmaps = false;
    sources.set(source, sheet);
  }

  return sheet.clone();
};

export const setCell = (
  map: T.Texture,
  frame: Pick<Phaser.Textures.Frame, "cutX" | "cutY" | "cutWidth" | "cutHeight">,
  width: number,
  height: number,
  facing: number,
) => {
  const { cutX, cutY, cutWidth, cutHeight } = frame;
  map.repeat.set((facing * cutWidth) / width, cutHeight / height);
  map.offset.set((cutX + (facing < 0 ? cutWidth : 0)) / width, 1 - (cutY + cutHeight) / height);
};

export const createActor = (host: Phaser.Scene, key: string, height: number) => {
  const idle = host.anims.get(`${key}-idle`);
  const walk = host.anims.get(`${key}-walk`);
  const attack = host.anims.exists(`${key}-attack`) ? host.anims.get(`${key}-attack`) : null;
  const first = idle?.frames[0]?.frame;

  if (!idle || !first || !walk) {
    throw new Error(`Missing animation for ${key}`);
  }

  const maps = new Map([[first.source, sheetMap(first)]]);
  const [foot, size] = metrics.get(key.split("-")[1] ?? "") ?? [128, 72];
  const material = new T.SpriteMaterial({ alphaTest: 0.4, transparent: false, toneMapped: false });
  const sprite = new T.Sprite(material);
  const root = new T.Group();
  root.add(sprite);
  sprite.center.set(0.5, 1 - foot / first.cutHeight);
  const side = (first.cutHeight * height) / size;
  sprite.scale.set(side, side, 1);

  const display = (frame: Phaser.Textures.Frame, facing: number) => {
    const { source } = frame;
    let map = maps.get(source);

    if (!map) {
      map = sheetMap(frame);
      maps.set(source, map);
    }

    material.map = map;
    setCell(map, frame, source.width, source.height, facing);
  };

  const pivot = key === "e-minotaur" ? (28 * height) / size : 0;

  const pose = (
    time: number,
    motion: number,
    action: number,
    cast: number,
    facing = 1,
    fall = 0,
    cue?: AttackCue,
    now = 0,
  ) => {
    let clip = motion > 0.025 ? walk : idle;
    let index = Math.floor(time * clip.frameRate) % clip.frames.length;
    const strike = cue && attack ? attackClipFrame(cue, now, key, attack.frames.length) : null;
    const progress = Math.max(cast, action);

    if (attack && (strike !== null || progress > 0)) {
      clip = attack;
      index = strike ?? Math.min(clip.frames.length - 1, Math.floor(progress * clip.frames.length));
    }

    const frame = clip.frames[index]?.frame ?? first;
    display(frame, facing);
    const lean = cue && !attack ? attackPose(cue, now) : null;
    material.rotation = -facing * fall * 1.4 - ((lean?.angle ?? 0) * Math.PI) / 180;
    sprite.position.set((lean?.x ?? 0) + facing * pivot, 2, 0);
  };

  pose(0, 0, 0, 0);

  return {
    root,
    pose,
    dispose() {
      for (const map of maps.values()) {
        map.dispose();
      }

      material.dispose();
    },
  };
};
