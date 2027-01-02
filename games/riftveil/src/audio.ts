import { createMuteSetting } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import { asset } from "./asset.ts";
import type { CombatEvent } from "./state.ts";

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

  for (const name of ["wind", "flare", "dash", "nova", "storm", "hit", "strike", "ko", "burn", "return"]) {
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
  ["fire", "flare"],
  ["cast", "storm"],
  ["release", "nova"],
  ["heal", "return"],
  ["block", "hit"],
  ["shatter", "ko"],
  ["jump", "dash"],
  ["doubleJump", "dash"],
  ["blinkIn", "return"],
  ["escape", "return"],
  ["lava", "burn"],
  ["arm", "dash"],
  ["browse", "dash"],
  ["pick", "nova"],
]);

const play = (name: string, volume: number, rate: number, pan: number) => {
  const clip = clips.get(aliases.get(name) ?? name);

  if (!mixer || !clip || savedSound.get()) {
    return;
  }

  const { ctx, master } = mixer;
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  const side = ctx.createStereoPanner();
  src.buffer = clip;
  src.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
  gain.gain.value = volume;
  side.pan.value = pan;
  src.connect(gain).connect(side).connect(master);
  src.start();
};

/** Something that happened in the arena, `volume` 0 to 1 and from the side it came. */
export const hear = (e: CombatEvent, volume: number, pan: number) => {
  const force = Math.hypot(e.pushX ?? 0, e.pushZ ?? 0);
  play(e.k, volume * 0.5, 1 - Math.min(0.25, force * 0.006), pan);
};

/** A sound of the interface. */
export const cue = (name: string) => {
  play(name, 0.25, 1, 0);
};
