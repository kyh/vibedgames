import { createMuteSetting } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import { heroes } from "./roster.ts";
import type { Hero, Match, SimEvent } from "./sim.ts";

const mixer = () => {
  const context = new AudioContext({ latencyHint: "interactive" });
  const master = context.createGain();
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.13;
  limiter.connect(master).connect(context.destination);
  const sheet = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = sheet.getChannelData(0);

  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  return { context, limiter, master, sheet };
};

type Mixer = ReturnType<typeof mixer>;

const effect = (bus: Mixer, level = 1, pan = 0) => {
  const { context, limiter, sheet } = bus;
  const now = context.currentTime;
  const output = context.createStereoPanner();
  output.pan.value = pan;
  output.connect(limiter);
  let active = 0;

  const track = (source: AudioScheduledSourceNode) => {
    active += 1;
    source.addEventListener(
      "ended",
      () => {
        active -= 1;

        if (active === 0) {
          output.disconnect();
        }
      },
      { once: true },
    );
  };

  const envelope = (start: number, duration: number, gain: number, attack: number) => {
    const g = context.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(level * gain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.00001, start + duration);
    g.connect(output);

    return g;
  };

  const snap = (
    from: number,
    to: number,
    duration: number,
    gain: number,
    delay = 0,
    attack = 0.002,
  ) => {
    const start = now + delay;
    const sound = context.createBufferSource();
    track(sound);
    sound.buffer = sheet;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.72;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    sound.connect(filter).connect(envelope(start, duration, gain, attack));
    sound.start(start, Math.random() * (1 - duration), duration);
  };

  const sweep = (from: number, to: number, duration: number, gain: number, delay = 0) => {
    const start = now + delay;
    const osc = context.createOscillator();
    track(osc);
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    osc.connect(envelope(start, duration, gain, 0.003));
    osc.start(start);
    osc.stop(start + duration);
  };

  return { snap, sweep };
};

type Effect = ReturnType<typeof effect>;

const shot = ({ snap, sweep }: Effect, hero: Hero) => {
  const detune = 0.92 + Math.random() * 0.16;

  if (hero === 0) {
    snap(3900 * detune, 310, 0.138, 0.49);
    sweep(246 * detune, 49, 0.123, 0.29);
    snap(1900, 820, 0.063, 0.17, 0.047);
  } else if (hero === 1) {
    snap(2180 * detune, 85, 0.52, 0.79);
    sweep(165 * detune, 32, 0.47, 0.48);
    snap(3740, 470, 0.16, 0.48, 0.018);
    snap(1700, 160, 0.14, 0.27, 0.287);
  } else if (hero === 2) {
    sweep(1330 * detune, 123, 0.194, 0.2);
    snap(5500 * detune, 300, 0.24, 0.33);
    sweep(201, 48, 0.27, 0.22);
  } else if (hero === 3) {
    snap(5000 * detune, 600, 0.088, 0.41);
    sweep(410 * detune, 62, 0.091, 0.22);
  } else if (hero === 4) {
    snap(2510 * detune, 160, 0.23, 0.64);
    sweep(215 * detune, 43, 0.32, 0.38);
    sweep(1740, 728, 0.09, 0.12, 0.018);
    snap(4280, 184, 0.18, 0.32, 0.17);
  } else if (hero === 5) {
    sweep(763 * detune, 202, 0.11, 0.17);
    snap(2980, 375, 0.098, 0.35);
  } else if (hero === 6) {
    snap(5680 * detune, 432, 0.34, 0.65);
    sweep(341 * detune, 41, 0.39, 0.36);
    snap(1890, 231, 0.42, 0.39, 0.138);
    snap(4351, 722, 0.14, 0.26, 0.372);
  } else if (hero === 7) {
    sweep(1923 * detune, 161, 0.1, 0.13);
    snap(1337, 6030 * detune, 0.097, 0.37);
    sweep(238, 67, 0.14, 0.17);
  } else if (hero === 8) {
    snap(1430 * detune, 117, 0.48, 0.68);
    sweep(121 * detune, 38, 0.42, 0.45);
    snap(482, 5270, 0.48, 0.4, 0.023, 0.062);
  } else {
    sweep(441 * detune, 110, 0.18, 0.24);
    snap(4020 * detune, 726, 0.23, 0.37);
    sweep(1592, 2381, 0.15, 0.064, 0.023);
  }
};

const spells: Record<Hero, (fx: Effect, shift: boolean) => void> = {
  0: ({ snap, sweep }, shift) => {
    if (shift) {
      snap(600, 4300, 0.34, 0.48, 0, 0.064);
      snap(2300, 188, 0.35, 0.36, 0.064);
    } else {
      for (let i = 0; i < 4; i += 1) {
        snap(4280, 870, 0.19, 0.36 - i * 0.074, i * 0.096, 0.011);
      }

      sweep(823, 242, 0.46, 0.085);
    }
  },
  1: ({ snap, sweep }, shift) => {
    if (shift) {
      sweep(198, 1400, 0.41, 0.16);
      snap(711, 5000, 0.27, 0.49);
      sweep(110, 129, 0.48, 0.19, 0.03);
    } else {
      sweep(273, 34, 0.56, 0.48);
      snap(1083, 91, 0.75, 0.73);
      snap(5300, 526, 0.29, 0.32, 0.055);
    }
  },
  2: ({ snap, sweep }, shift) => {
    snap(550, 3890, 0.58, 0.42, 0, 0.061);

    if (shift) {
      sweep(70, 254, 0.34, 0.21);
    } else {
      sweep(618, 1455, 0.49, 0.078);
      sweep(904, 2361, 0.48, 0.059, 0.036);
    }
  },
  3: ({ snap, sweep }, shift) => {
    if (shift) {
      sweep(1820, 96, 0.189, 0.12);
      snap(900, 5442, 0.24, 0.49, 0, 0.04);
      snap(4122, 175, 0.22, 0.38, 0.124);
    } else {
      snap(127, 3511, 0.54, 0.43, 0, 0.182);
      sweep(153, 944, 0.44, 0.17);
    }
  },
  4: ({ snap, sweep }, shift) => {
    if (shift) {
      snap(407, 1712, 0.48, 0.53);
      sweep(69, 158, 0.48, 0.35);
      snap(1983, 107, 0.46, 0.54, 0.19);
    } else {
      for (const delay of [0, 0.11, 0.19, 0.25]) {
        snap(3742, 682, 0.11, 0.44, delay);
        sweep(557, 229, 0.12, 0.12, delay);
      }
    }
  },
  5: ({ snap, sweep }, shift) => {
    for (let i = 0; i < 3; i += 1) {
      const delay = i * (shift ? 0.079 : 0.14);
      sweep(shift ? 94 : 1206, shift ? 364 : 413, 0.21, shift ? 0.24 : 0.11, delay);
      snap(810, 4150, 0.19, 0.25, delay);
    }
  },
  6: ({ snap, sweep }, shift) => {
    snap(shift ? 4603 : 162, shift ? 680 : 3822, 0.52, 0.45, 0, 0.041);
    sweep(shift ? 278 : 106, shift ? 45 : 1236, 0.51, 0.2);
    snap(3581, 542, 0.12, 0.35, 0.221);
  },
  7: ({ snap, sweep }, shift) => {
    if (shift) {
      sweep(256, 1673, 0.25, 0.14);
      snap(723, 5112, 0.44, 0.48, 0, 0.053);
      snap(1910, 232, 0.17, 0.39, 0.13);
    } else {
      for (const delay of [0, 0.036, 0.11, 0.137, 0.209]) {
        snap(6152, 441, 0.147, 0.39, delay);
        sweep(1724, 102, 0.087, 0.13, delay);
      }
    }
  },
  8: ({ snap, sweep }, shift) => {
    snap(shift ? 214 : 2592, shift ? 3620 : 219, 0.75, 0.68, 0, shift ? 0.26 : 0.026);
    sweep(shift ? 68 : 227, shift ? 287 : 42, 0.59, 0.39);
    snap(981, 108, 0.44, 0.54, 0.28);
  },
  9: ({ snap, sweep }, shift) => {
    snap(1439, 5012, 0.42, 0.32, 0, 0.053);
    sweep(shift ? 311 : 853, shift ? 157 : 1964, 0.43, shift ? 0.25 : 0.086);
    sweep(1233, 2473, 0.58, 0.073, 0.062);
  },
};

const impact = (
  { snap, sweep }: Effect,
  event: Extract<SimEvent, { type: "hit" | "heal" | "kill" }>,
) => {
  if (event.type === "heal") {
    sweep(530, 1430, 0.34, 0.079);
    snap(1900, 5770, 0.21, 0.11, 0.035);
  } else if (event.type === "kill") {
    snap(3700, 322, 0.4, 0.29);

    if (event.target === 0) {
      sweep(191, 43, 0.54, 0.27);
    } else {
      sweep(1820, 1220, 0.27, 0.12);
    }
  } else if (event.target === 0) {
    snap(1543, 130, 0.23, 0.44);
    sweep(102, 58, 0.19, 0.29);
  } else {
    snap(4800, 3300, 0.055, 0.24, 0.018);
    const freq = event.head ? 2110 : 1370;
    sweep(freq, freq * 0.81, 0.098, 0.12, 0.021);
  }
};

const flag = ({ snap, sweep }: Effect, event: Extract<SimEvent, { type: "flag" }>) => {
  const scoring = event.action === "capture";
  const positive = event.team === (event.action === "take" || scoring ? 1 : 0);
  snap(2610, 318, 0.37, 0.29);
  sweep(positive ? 600 : 392, positive ? 1353 : 133, scoring ? 0.51 : 0.31, 0.14);

  if (scoring) {
    snap(500, 4019, 0.63, 0.41, 0.086, 0.089);
    sweep(156, 72, 0.56, 0.23, 0.14);
  }
};

const resume = async (context: AudioContext) => {
  try {
    await context.resume();
  } catch {
    // WARNING: A later user gesture can try again if autoplay is still blocked.
  }
};

const savedSound = createMuteSetting("paper-rush");

export class GameAudio {
  private bus?: Mixer;

  /** The speaker buttons' state. Call `set` from the tap itself, so the browser lets sound start. */
  readonly mute: MuteAccessor = {
    get: savedSound.get,
    set: (muted) => {
      savedSound.set(muted);
      this.unlock();

      if (this.bus) {
        const { context, master } = this.bus;
        master.gain.setTargetAtTime(muted ? 0 : 0.52, context.currentTime, 0.006);
      }

      this.menu(false);
    },
  };

  unlock() {
    if (!this.bus && typeof AudioContext !== "undefined") {
      try {
        this.bus = mixer();
        this.bus.master.gain.value = savedSound.get() ? 0 : 0.52;
      } catch {
        // WARNING: Games embedded in a restricted browser can still run without sound.
        return;
      }
    }

    const context = this.bus?.context;

    if (context?.state === "suspended") {
      void resume(context);
    }
  }

  menu(play: boolean) {
    if (savedSound.get() || !this.bus) {
      return;
    }

    const { snap, sweep } = effect(this.bus);
    snap(4260, 643, 0.081, 0.27);
    sweep(530, 332, 0.062, 0.095);

    if (play) {
      snap(491, 3000, 0.34, 0.42, 0.01, 0.041);
      sweep(183, 51, 0.21, 0.19, 0.058);
    }
  }

  event(match: Match, event: SimEvent) {
    if (savedSound.get() || !this.bus || event.type === "link") {
      return;
    }

    if (event.type === "flag") {
      flag(effect(this.bus), event);

      return;
    }

    if (event.type === "hit" || event.type === "kill" || event.type === "heal") {
      if (event.actor === 0 || event.target === 0) {
        impact(effect(this.bus), event);
      }

      return;
    }

    const actor = match.actors[event.actor];

    if (!actor) {
      return;
    }

    const { player } = match;
    const dx = actor.x - player.x;
    const dz = actor.z - player.z;
    const distance = Math.hypot(dx, dz);
    const volume = actor === player ? 1 : 0.44 / (1 + (distance / 9) ** 2);

    if (volume < 0.023) {
      return;
    }

    const pan =
      (0.8 * (Math.cos(player.yaw) * dx - Math.sin(player.yaw) * dz)) / Math.max(2, distance);

    const fx = effect(this.bus, volume, pan);

    switch (event.type) {
      case "shot": {
        shot(fx, actor.hero);
        break;
      }

      case "cast": {
        spells[actor.hero](fx, event.slot === "shift");
        break;
      }

      case "jump": {
        fx.snap(610, 1384, 0.21, 0.32);
        break;
      }

      case "respawn": {
        fx.snap(4120, 380, 0.47, 0.25, 0, 0.059);
        break;
      }

      case "reload": {
        const duration = heroes[actor.hero].reload;
        fx.snap(1300, 439, 0.18, 0.34);
        fx.snap(3412, 673, 0.11, 0.32, duration * 0.22);
        fx.snap(726, 3418, 0.32, 0.28, duration * 0.43, 0.054);
        fx.sweep(240, 81, 0.16, 0.21, duration * 0.66);
        fx.snap(2800, 310, 0.12, 0.45, duration * 0.66);
        fx.snap(1900, 240, 0.21, 0.51, duration * 0.84);
        break;
      }

      default: {
        break;
      }
    }
  }

  win(won: boolean) {
    if (savedSound.get() || !this.bus) {
      return;
    }

    const { snap, sweep } = effect(this.bus);

    if (won) {
      sweep(271, 2326, 0.5, 0.21);
      snap(1080, 290, 0.61, 0.66, 0.31);

      for (let i = 0; i < 12; i += 1) {
        snap(1600 + Math.random() * 4400, 425, 0.19, 0.29, 0.36 + Math.random() * 0.72);
      }
    } else {
      sweep(218, 48, 0.74, 0.24);

      for (let i = 0; i < 9; i += 1) {
        snap(1500 + Math.random() * 1900, 310, 0.18, 0.29, i * 0.056);
      }
    }
  }
}
