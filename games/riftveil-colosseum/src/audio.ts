import { createMuteSetting } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import { createDirector } from "./audio/director.ts";
import { createMixer } from "./audio/mixer.ts";
import type { CombatEvent } from "./state.ts";

const savedSound = createMuteSetting("riftveil-colosseum");

const open = (playing: boolean) => {
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const mixer = createMixer(ctx, matchMedia("(pointer: coarse)").matches);
  mixer.output.gain.value = savedSound.get() ? 0 : 1;
  mixer.wind(playing ? 0.1 : 0, 0, 0.01);
  void mixer.blow();

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      void ctx.resume();
    }
  });

  return { ctx, mixer, director: createDirector(mixer) };
};

let sound: ReturnType<typeof open> | undefined;

export const enableAudio = (playing: boolean) => {
  sound ??= open(playing);
  void sound.ctx.resume();

  return sound;
};

/** The speaker buttons' state. Call `set` from the tap itself, so the browser lets sound start. */
export const createMute: (playing: () => boolean) => MuteAccessor = (playing) => ({
  get: savedSound.get,
  set: (muted) => {
    savedSound.set(muted);
    const { ctx, mixer } = enableAudio(playing());
    mixer.output.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
  },
});

export const windVolume = (level: number, delay: number) => {
  sound?.mixer.wind(level, sound.ctx.currentTime, delay);
};

/** Something that happened in the arena, `volume` 1 for the player's own and less for others, from the side it came. */
export const hear = (e: CombatEvent, volume: number, pan: number) => {
  // WARNING: While the clock is suspended sounds would pile up and all start at once.
  if (sound?.ctx.state === "running" && !savedSound.get()) {
    sound.director.hear(e, volume, pan, sound.ctx.currentTime);
  }
};

/** A sound of the interface or the match, by a name in audio/moments.ts. */
export const cue = (name: string) => {
  if (sound?.ctx.state === "running" && !savedSound.get()) {
    sound.director.cue(name, sound.ctx.currentTime);
  }
};
