import { createBank } from "./bank.ts";
import type { Clip } from "./bank.ts";

/** One recording inside a sound. Times are in seconds from the moment the sound belongs to. */
export interface Layer {
  clip: Clip;
  gain?: number;
  at?: number;
  /** Ends exactly here instead, however long it is: for what builds up to a moment. */
  until?: number;
  /** Cut to this many seconds. */
  length?: number;
  attack?: number;
  /** Seconds it takes to die away where it is cut. */
  fade?: number;
  /** Speed, and pitch with it. */
  rate?: number;
  /** The speed at its end, as a multiple of the speed at its start. */
  bend?: number;
  /** Played backwards. */
  back?: boolean;
  /** Keeps only what lies above, or below, this many hertz. */
  above?: number;
  below?: number;
}

export type Bus = "crowd" | "self" | "strike" | "ui";

export interface Placing {
  bus: Bus;
  /** 0 to 1. */
  level: number;
  pan: number;
  /** Metres away: the farther, the duller and the more room. */
  distance: number;
  /** When it is due, on the audio clock. */
  when: number;
  /** What is played under a name can be hushed by it. */
  group?: string;
  /** Scales every time in the sound. */
  stretch?: number;
  /** Scales every pitch in the sound. */
  tune?: number;
}

interface Span {
  start: number;
  end: number;
}

interface Voice {
  spans: Span[];
  end: number;
  rank: number;
  out: GainNode;
  group: string | undefined;
}

const ceiling = 0.84;
const knee = 0.62;

const softClip = () =>
  Float32Array.from({ length: 4097 }, (_, i) => {
    const x = i / 2048 - 1;
    const over = Math.max(0, Math.abs(x) - knee) / (ceiling - knee);

    return Math.sign(x) * (Math.min(Math.abs(x), knee) + (ceiling - knee) * Math.tanh(over));
  });

const courtyard = (ctx: BaseAudioContext, seconds: number) => {
  const room = ctx.createBuffer(2, Math.round(seconds * ctx.sampleRate), ctx.sampleRate);

  for (const channel of [0, 1]) {
    const samples = room.getChannelData(channel);
    let dull = 0;

    for (let i = 0; i < samples.length; i += 1) {
      const t = i / samples.length;
      dull += (Math.random() * 2 - 1 - dull) * (0.5 - 0.42 * t);
      samples[i] = t < 0.012 ? 0 : dull * (1 - t) ** 3.2;
    }
  }

  return room;
};

const priority: Record<Bus, number> = { crowd: 0, self: 3, strike: 1, ui: 4 };

const sounding = (voice: Voice, when: number) =>
  voice.spans.filter((s) => s.start <= when && s.end > when).length;

const silence = (voice: Voice, when: number) => {
  voice.out.gain.setTargetAtTime(0, when, 0.012);
  voice.end = when;
};

const timing = (layer: Layer, duration: number, pitch: number, { when, stretch = 1 }: Placing) => {
  const { at = 0, bend = 1, until } = layer;
  const rate = (layer.rate ?? 1) * pitch;
  const pace = bend === 1 ? rate : (rate * (bend - 1)) / Math.log(bend);
  const whole = duration / pace;

  if (until !== undefined) {
    const length = Math.min(whole, until * stretch);
    const start = when + until * stretch - length;

    return {
      rate,
      start,
      length,
      end: start + length,
      offset: Math.max(0, duration - length * pace),
      fade: Math.min(layer.fade ?? 0.008, length * 0.8),
    };
  }

  const length = Math.min(whole, layer.length ?? whole);
  const start = when + at * stretch;
  const cut = length < whole - 0.001 || layer.fade !== undefined;

  return {
    rate,
    start,
    length,
    end: start + length,
    offset: 0,
    fade: cut ? Math.min(layer.fade ?? 0.07, length * 0.8) : 0,
  };
};

const filtered = (ctx: BaseAudioContext, source: AudioNode, { above, below }: Layer) => {
  let node = source;

  if (above !== undefined) {
    node = node.connect(new BiquadFilterNode(ctx, { type: "highpass", frequency: above }));
  }

  if (below !== undefined) {
    node = node.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: below }));
  }

  return node;
};

const chain = (ctx: BaseAudioContext, small: boolean) => {
  const output = ctx.createGain();
  const clip = ctx.createWaveShaper();
  clip.curve = softClip();

  const limiter = new DynamicsCompressorNode(ctx, {
    threshold: -5,
    ratio: 20,
    knee: 0,
    attack: 0.001,
    release: 0.08,
  });

  const glue = new DynamicsCompressorNode(ctx, {
    threshold: -14,
    ratio: 3,
    knee: 12,
    attack: 0.004,
    release: 0.16,
  });

  const fight = new GainNode(ctx, { gain: 0.6 });
  fight.connect(glue).connect(limiter).connect(clip).connect(output).connect(ctx.destination);
  const crowd = ctx.createGain();
  crowd.connect(fight);
  const wind = new GainNode(ctx, { gain: 0 });
  const calm = ctx.createGain();
  wind.connect(calm).connect(limiter);
  const ui = new GainNode(ctx, { gain: 0.68 });
  ui.connect(limiter);
  const room = new ConvolverNode(ctx, { buffer: courtyard(ctx, small ? 0.7 : 1.3) });
  room.connect(fight);

  const buses: Record<Bus, AudioNode> = { crowd, self: fight, strike: fight, ui };

  return { output, buses, room, wind, yielding: [crowd.gain, calm.gain] };
};

export interface Mixer {
  /** Settles when every recording is there, or has failed to come. */
  ready: Promise<unknown>;
  output: GainNode;
  /** Sources that sound at a time. */
  busy: (when: number) => number;
  /** Starts the bed of wind as soon as it is there. */
  blow: () => Promise<void>;
  wind: (level: number, when: number, delay: number) => void;
  /** Plays layers as one sound. The first matter most: from afar or in a crowd the last are left out. */
  play: (layers: readonly Layer[], placing: Placing) => void;
  /** Ends what was played under a name, if it still sounds or waits. */
  hush: (group: string, when: number) => void;
  /** Everyone else and the wind step back just after the sound that they make way for has begun. */
  duck: (depth: number, hold: number, when: number) => void;
}

export const createMixer = (ctx: BaseAudioContext, small: boolean) => {
  const bank = createBank(ctx);
  const { output, buses, room, wind, yielding } = chain(ctx, small);
  const most = small ? 18 : 32;
  let voices: Voice[] = [];
  let duckDepth = 1;
  let duckEnd = 0;

  const busy = (when: number) => voices.reduce((n, voice) => n + sounding(voice, when), 0);

  const admit = (n: number, rank: number, when: number) => {
    voices = voices.filter((v) => v.end > when);

    while (most - busy(when) < n) {
      const [least] = voices
        .filter((v) => v.rank < rank && sounding(v, when) > 0)
        .toSorted((a, b) => a.rank - b.rank);

      if (!least) {
        break;
      }

      silence(least, when);
      voices = voices.filter((v) => v !== least);
    }

    return Math.min(n, Math.max(0, most - busy(when)));
  };

  const sound = (layer: Layer, out: AudioNode, placing: Placing) => {
    const { buffer, tune } = bank.draw(layer.clip, layer.back === true);

    if (!buffer) {
      return [];
    }

    const { rate, start, length, end, offset, fade } = timing(
      layer,
      buffer.duration,
      tune * (placing.tune ?? 1),
      placing,
    );

    const src = new AudioBufferSourceNode(ctx, { buffer });
    const envelope = new GainNode(ctx, { gain: 0 });
    const gain = (layer.gain ?? 1) * (0.94 + Math.random() * 0.12);
    src.playbackRate.setValueAtTime(rate, start);

    if (layer.bend !== undefined) {
      src.playbackRate.exponentialRampToValueAtTime(rate * layer.bend, end);
    }

    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(
      gain,
      start + Math.min(layer.attack ?? 0.002, length - fade),
    );

    if (fade > 0) {
      envelope.gain.setValueAtTime(gain, end - fade);
      envelope.gain.linearRampToValueAtTime(0, end);
    }

    filtered(ctx, src, layer).connect(envelope).connect(out);
    src.start(start, offset);
    src.stop(end + 0.01);

    return [{ start, end }];
  };

  const seat = ({ bus, level, pan, distance }: Placing) => {
    const out = new GainNode(ctx, { gain: level });
    const side = new StereoPannerNode(ctx, { pan });

    if (distance > 1) {
      const frequency = Math.max(900, 20_000 * Math.exp(-distance / 11));
      out.connect(new BiquadFilterNode(ctx, { type: "lowpass", Q: 0.4, frequency })).connect(side);
    } else {
      out.connect(side);
    }

    side.connect(buses[bus]);

    if (bus !== "ui") {
      const gain = 0.07 + Math.min(0.2, distance * 0.012);
      side.connect(new GainNode(ctx, { gain })).connect(room);
    }

    return out;
  };

  const mixer: Mixer = {
    ready: bank.ready,
    output,
    busy,

    blow: async () => {
      await bank.ready;
      const { buffer } = bank.draw("wind", false);

      if (buffer) {
        const src = new AudioBufferSourceNode(ctx, { buffer, loop: true });
        src.connect(wind);
        src.start();
      }
    },

    wind: (level: number, when: number, delay: number) => {
      wind.gain.setTargetAtTime(level, when, delay);
    },

    play: (layers: readonly Layer[], placing: Placing) => {
      const { bus, level, distance, when, group } = placing;

      if (level < 0.03) {
        return;
      }

      const detail = distance < 9 ? 1 : 0.7;
      const rank = priority[bus] + level;
      const count = admit(Math.ceil(layers.length * (distance < 18 ? detail : 0.45)), rank, when);

      if (count === 0) {
        return;
      }

      const out = seat(placing);
      const spans = layers.slice(0, count).flatMap((layer) => sound(layer, out, placing));

      if (spans.length > 0) {
        voices.push({ spans, end: Math.max(...spans.map((s) => s.end)), rank, out, group });
      }
    },

    hush: (group: string, when: number) => {
      for (const voice of voices) {
        if (voice.group === group && voice.end > when) {
          silence(voice, when);
        }
      }

      voices = voices.filter((v) => v.end > when);
    },

    duck: (depth: number, hold: number, when: number) => {
      if (when < duckEnd && depth > duckDepth) {
        return;
      }

      duckDepth = depth;
      duckEnd = when + hold;

      for (const gain of yielding) {
        gain.cancelScheduledValues(when);
        gain.setTargetAtTime(depth, when + 0.03, 0.015);
        gain.setTargetAtTime(1, when + 0.03 + hold, 0.2);
      }
    },
  };

  return mixer;
};
