import { createMuteSetting } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import { asset } from "./asset.ts";
import { skills } from "./sim.ts";

const clips = new Map<string, AudioBuffer>();
const savedSound = createMuteSetting("riftveil");

const createMixer = (playing: boolean) => {
  const ctx = new AudioContext();
  const master = ctx.createDynamicsCompressor();
  const output = ctx.createGain();
  output.gain.value = savedSound.get() ? 0 : 1;
  master.connect(output).connect(ctx.destination);
  const ambience = ctx.createGain();
  ambience.gain.value = playing ? 0.1 : 0;
  ambience.connect(master);

  const load = async (name: string) => {
    try {
      const response = await fetch(asset(`${name}.mp3`));
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());

      if (name === "wind") {
        const wind = ctx.createBufferSource();
        wind.buffer = buffer;
        wind.loop = true;
        wind.connect(ambience);
        wind.start();
      } else {
        clips.set(name, buffer);
      }
    } catch (error) {
      console.error(error);
    }
  };

  for (const name of ["wind", ...skills, "hit", "strike", "ko", "burn", "return"]) {
    void load(name);
  }

  return { ctx, master, output, ambience };
};

let mixer: ReturnType<typeof createMixer> | undefined;

export const enableAudio = (playing: boolean) => {
  mixer ??= createMixer(playing);
  void mixer.ctx.resume();

  return mixer;
};

/** The speaker buttons' state. Call `set` from the tap itself, so the browser lets sound start. */
export const createMute: (playing: () => boolean) => MuteAccessor = (playing) => ({
  get: savedSound.get,
  set: (muted) => {
    savedSound.set(muted);
    const { ctx, output } = enableAudio(playing());
    output.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
  },
});

export const windVolume = (level: number, delay: number) => {
  if (mixer) {
    mixer.ambience.gain.setTargetAtTime(level, mixer.ctx.currentTime, delay);
  }
};

const aliases = new Map([
  ["block", "hit"],
  ["shatter", "ko"],
  ["jump", "dash"],
  ["doubleJump", "dash"],
  ["blink", "dash"],
  ["blinkIn", "return"],
  ["escape", "return"],
]);

const levels = new Map([
  ["flare", 0.34],
  ["block", 0.4],
  ["jump", 0.28],
  ["doubleJump", 0.36],
  ["blink", 0.36],
  ["blinkIn", 0.46],
  ["return", 1],
]);

export const sound = (name: string, volume: number, force = 0) => {
  const clip = clips.get(aliases.get(name) ?? name);

  if (!mixer || !clip || savedSound.get()) {
    return;
  }

  const { ctx, master } = mixer;
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = clip;
  const pitch = name === "doubleJump" ? 1.32 : 0.95;
  src.playbackRate.value = pitch + Math.random() * 0.1 - Math.min(0.22, force * 0.006);
  gain.gain.value = volume * (levels.get(name) ?? 0.64);
  src.connect(gain).connect(master);
  src.start();
};
