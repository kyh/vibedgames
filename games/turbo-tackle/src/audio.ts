import { createMuteSetting } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import type { MatchEvent } from "./sim.ts";

const savedSound = createMuteSetting("turbo-tackle");

type Cue = MatchEvent["type"] | "click" | "tick" | "boost" | "jet";

const effects: Record<Cue, [number, number, number, number, number]> = {
  boost: [200, 85, 270, 0.09, 0.17],
  bounce: [140, 210, 58, 0.15, 0.04],
  bump: [185, 180, 46, 0.16, 0.24],
  click: [75, 580, 950, 0.09, 0.02],
  dash: [180, 550, 70, 0.09, 0.18],
  go: [310, 860, 890, 0.1, 0.01],
  goal: [760, 205, 395, 0.15, 0.16],
  hit: [190, 300, 55, 0.25, 0.18],
  jet: [500, 94, 94, 0.03, 0.055],
  jump: [200, 180, 710, 0.11, 0.035],
  over: [700, 255, 155, 0.15, 0.06],
  overtime: [500, 120, 470, 0.12, 0.025],
  pad: [175, 540, 1480, 0.1, 0.015],
  tick: [135, 460, 410, 0.095, 0],
};

const render = (ctx: AudioContext, cue: Cue) => {
  const [ms, from, to, pulse, noise] = effects[cue];
  const buffer = ctx.createBuffer(1, ms * 12, 12_000);
  const samples = buffer.getChannelData(0);
  let phase = 0;
  let rumble = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const t = i / samples.length;
    phase = (phase + (from + (to - from) * t) / buffer.sampleRate) % 1;
    const wave = 4 * Math.abs(phase - 0.5) - 1;
    rumble = rumble * 0.6 + (Math.random() - 0.5);
    const env = cue === "jet" ? 1 : Math.min(i / 30, 1) * (1 - t) ** 2;

    const blast =
      cue === "goal"
        ? 0.43 * Math.sin(2 * Math.PI * (41 * t + 10 * (1 - Math.exp(-14 * t)))) * Math.exp(-4 * t)
        : 0;

    samples[i] = (Math.round((wave * pulse + rumble * noise + blast) * 256) / 256) * env;
  }

  return buffer;
};

const activate = async (attempt: Promise<void>) => {
  try {
    await attempt;
  } catch {
    // WARNING: Autoplay restrictions can reject playback until the next user gesture.
  }
};

export class AudioEngine {
  private playing = false;
  private ctx?: AudioContext;
  private master?: GainNode;
  private music?: HTMLAudioElement;
  private jet: AudioBufferSourceNode | null = null;
  private readonly samples = new Map<Cue, AudioBuffer>();

  /** The speaker buttons' state. Call `set` from the tap itself, so the browser lets sound start. */
  readonly mute: MuteAccessor = {
    get: savedSound.get,
    set: (muted) => {
      savedSound.set(muted);

      if (muted) {
        this.sync();
      } else {
        this.unlock();
        this.click();
      }
    },
  };

  constructor() {
    document.addEventListener("visibilitychange", () => {
      this.sync();
    });
  }

  unlock() {
    if (savedSound.get() || document.hidden || typeof AudioContext === "undefined") {
      return;
    }

    try {
      if (!this.ctx) {
        const ctx = new AudioContext();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.connect(ctx.destination);
        const music = new Audio(`${import.meta.env.BASE_URL}overtime.mp3`);
        music.loop = true;
        const level = ctx.createGain();
        level.gain.value = 0.23;
        ctx.createMediaElementSource(music).connect(level).connect(this.master);
        this.music = music;
      }

      if (this.ctx.state === "suspended") {
        void activate(this.ctx.resume());
      }

      this.sync();
    } catch {
      // WARNING: An embedded player may lack access to audio output.
    }
  }

  setPlaying(playing: boolean) {
    this.playing = playing;
    this.sync();
  }

  private sync() {
    const audible = !savedSound.get() && !document.hidden;

    if (this.master) {
      this.master.gain.value = audible ? 1 : 0;
    }

    if (!(this.playing && audible)) {
      this.music?.pause();
      this.update(false);
    } else if (this.music?.paused === true) {
      void activate(this.music.play());
    }
  }

  private play(cue: Cue, volume = 1) {
    const { ctx, master } = this;

    if (
      !ctx ||
      !master ||
      savedSound.get() ||
      document.hidden ||
      (cue !== "click" && !this.playing)
    ) {
      return null;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.samples.get(cue) ?? render(ctx, cue);
    this.samples.set(cue, src.buffer);
    src.loop = cue === "jet";
    const level = ctx.createGain();
    level.gain.value = volume;
    src.connect(level).connect(master);
    src.start();

    return src;
  }

  update(boosting: boolean) {
    if (boosting && !this.jet && this.playing && !savedSound.get() && !document.hidden) {
      this.play("boost");
      this.jet = this.play("jet");
    } else if (!boosting && this.jet) {
      this.jet.stop();
      this.jet = null;
    }
  }

  click() {
    this.play("click");
  }

  tick() {
    this.play("tick");
  }

  event(e: MatchEvent) {
    this.play(e.type, 0.4 + 0.6 * e.power);
  }
}
