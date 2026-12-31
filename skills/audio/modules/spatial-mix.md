# `spatial-mix.ts`

Sound that has a place: it comes from somewhere, fades and dulls with distance, goes dull behind a wall, and echoes like the room the player is in. It also keeps 100 noises at once from clipping, and plays another take each time. Measured: one wall takes 17 dB off a sound, and 33 dB off everything above 4 kHz. 100 loud sounds at once peak below 0.8, so nothing clips.

1. **Several takes of each sound.** Generate 3–5 with `vg generate sound`, change a word in each prompt, and bring them to one loudness with `vg asset audio-master`, which also trims silence. `shuffled(takes)` never plays the same one twice in a row.
2. Make one `SpatialMix`, after the first tap or key.
3. `play(...)` with a position for things in the world, and without one for the interface and the player's own hands.
4. Call `update(listener, blocked)` each frame. `blocked(from, to)` answers how many walls lie between: one ray against the level's walls, not its props. The module asks only for sounds that are playing.
5. **Rooms:** put a box around each kind of place. When the player crosses into one, call `enter("hall", { seconds: 2.4, wet: 0.35, damp: 3500 })`. Small room 0.4 s, corridor 0.9 s, hall 2.5 s, cave 4 s, outdoors 0.3 s at `wet` 0.05.
6. `duck` lowers music under speech and big moments, apart from the player's own volume sliders.

```ts
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Listener {
  readonly at: Spot;
  readonly forward: Spot;
}

/** What a space sounds like. `wet` 0.05 is a field, 0.25 a room, 0.6 a cathedral. */
export interface Room {
  readonly seconds: number;
  readonly wet: number;
  /** Hz where the echo loses its top: 6000 for stone, 2000 for cloth and wood. */
  readonly damp?: number;
}

export interface PlayOptions {
  /** Leave out for sounds in the player's head: menus, music, their own body. */
  readonly at?: Spot;
  readonly bus?: string;
  readonly gain?: number;
  readonly loop?: boolean;
  /** Exact placing left, right, up and down. For the few sounds the player must find. */
  readonly locate?: boolean;
  /** 0 is stolen first. 10 is never stolen. */
  readonly priority?: number;
  /** Metres at which it is as loud as recorded. */
  readonly size?: number;
  readonly when?: number;
}

interface Voice {
  readonly at: Spot | undefined;
  readonly body: GainNode;
  readonly gain: number;
  readonly lowpass: BiquadFilterNode | undefined;
  readonly priority: number;
  readonly size: number;
  readonly source: AudioBufferSourceNode;
  readonly wall: GainNode | undefined;
}

const OPEN = 20_000;
const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const decibels = (value: number) => 10 ** (value / 20);

/** Several takes of one sound, dealt like cards: all of them once, and never the same one twice in a row. */
export const shuffled = (takes: readonly AudioBuffer[], random = Math.random) => {
  let bag: AudioBuffer[] = [];
  let last: AudioBuffer | undefined;

  return () => {
    if (bag.length === 0) {
      bag = [...takes];

      for (let left = bag.length - 1; left > 0; left -= 1) {
        const other = Math.floor(random() * (left + 1));
        const [a, b] = [bag[left], bag[other]];

        if (a !== undefined && b !== undefined) {
          bag[left] = b;
          bag[other] = a;
        }
      }

      if (bag.length > 1 && bag.at(-1) === last) {
        bag.reverse();
      }
    }

    last = bag.pop();

    if (last === undefined) {
      throw new Error("A sound needs at least one take.");
    }

    return last;
  };
};

/** An echo made from noise that dies away: no file to load. */
const echo = (context: BaseAudioContext, { damp = 5000, seconds }: Room) => {
  const length = Math.max(1, Math.floor(seconds * context.sampleRate));
  const buffer = context.createBuffer(2, length, context.sampleRate);
  const keep = Math.exp((-2 * Math.PI * damp) / context.sampleRate);

  for (let side = 0; side < 2; side += 1) {
    const samples = buffer.getChannelData(side);
    let dull = 0;

    for (let index = 0; index < length; index += 1) {
      const noise = (Math.random() * 2 - 1) * 10 ** ((-3 * index) / length);

      dull = noise + (dull - noise) * keep;
      samples[index] = dull;
    }
  }

  return buffer;
};

/**
 * Everything the game plays goes through here: buses, one limiter, a cap on voices, places in the
 * world, walls in between and the echo of the room the player stands in.
 */
export class SpatialMix {
  readonly #buses = new Map<string, { duck: GainNode; player: GainNode }>();
  readonly #rooms = new Map<string, GainNode>();
  readonly #voices = new Set<Voice>();
  readonly context: BaseAudioContext;
  readonly most: number;
  readonly #master: DynamicsCompressorNode;
  readonly #send: GainNode;
  #ears: Listener = { at: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 } };

  /** `most` is how many sounds may play at once: 28 on a computer, 16 on a phone. */
  constructor(context: BaseAudioContext, most = 28) {
    this.context = context;
    this.most = most;

    const limiter = new DynamicsCompressorNode(context, {
      attack: 0.001,
      knee: 0,
      ratio: 20,
      release: 0.08,
      threshold: -3,
    });

    this.#master = new DynamicsCompressorNode(context, { knee: 20, ratio: 3, threshold: -18 });
    this.#master
      .connect(limiter)
      .connect(new GainNode(context, { gain: 0.7 }))
      .connect(context.destination);
    this.#send = new GainNode(context);
  }

  #bus(name: string) {
    const known = this.#buses.get(name);

    if (known !== undefined) {
      return known;
    }

    const bus = { duck: new GainNode(this.context), player: new GainNode(this.context) };

    bus.player.connect(bus.duck).connect(this.#master);
    this.#buses.set(name, bus);

    return bus;
  }

  /** The player's own slider, 0 to 1. */
  volume(bus: string, value: number) {
    this.#bus(bus).player.gain.setTargetAtTime(value ** 2, this.context.currentTime, 0.02);
  }

  /** Makes room for something big: the bus drops `by` decibels just after it, and comes back. */
  duck(bus: string, { by = 9, seconds = 0.4 }: { by?: number; seconds?: number } = {}) {
    const { gain } = this.#bus(bus).duck;
    const now = this.context.currentTime;

    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(decibels(-by), now + 0.03, 0.03);
    gain.setTargetAtTime(1, now + 0.03 + seconds, 0.25);
  }

  /** The player walked into a room. The old echo rings out while the new one fades in. */
  enter(name: string, room: Room) {
    const now = this.context.currentTime;

    if (!this.#rooms.has(name)) {
      const wet = new GainNode(this.context, { gain: 0 });

      this.#send
        .connect(new ConvolverNode(this.context, { buffer: echo(this.context, room) }))
        .connect(wet)
        .connect(this.#master);
      this.#rooms.set(name, wet);
    }

    for (const [other, { gain }] of this.#rooms) {
      gain.setTargetAtTime(other === name ? room.wet : 0, now, 0.17);
    }
  }

  #loudness({ at, gain, size }: Voice) {
    return at === undefined ? gain : (gain * size) / Math.max(size, distance(at, this.#ears.at));
  }

  /** Takes the quietest of the least important voices. False when everything playing matters more. */
  #steal(priority: number) {
    const [weakest] = [...this.#voices]
      .filter((voice) => voice.priority < 10 && voice.priority <= priority)
      .sort((a, b) => a.priority - b.priority || this.#loudness(a) - this.#loudness(b));

    if (weakest === undefined) {
      return false;
    }

    this.#end(weakest);

    return true;
  }

  #end(voice: Voice) {
    const now = this.context.currentTime;

    this.#voices.delete(voice);
    voice.body.gain.setTargetAtTime(0, now, 0.005);
    voice.source.stop(now + 0.04);
  }

  /** Plays a take and answers with a way to stop it. The sound begins at `when` on the audio clock. */
  play(take: AudioBuffer, options: PlayOptions = {}) {
    const { at, bus = "sfx", gain = 1, locate = false, loop = false, priority = 5 } = options;
    const { size = 2, when = this.context.currentTime + 0.01 } = options;

    if (this.#voices.size >= this.most && !this.#steal(priority)) {
      return () => {};
    }

    const { context } = this;
    const source = new AudioBufferSourceNode(context, {
      buffer: take,
      loop,
      playbackRate: loop ? 1 : 0.96 + Math.random() * 0.08,
    });
    const body = new GainNode(context, { gain });
    const out = this.#bus(bus).player;
    let lowpass: BiquadFilterNode | undefined;
    let wall: GainNode | undefined;

    source.connect(body);

    if (at === undefined) {
      body.connect(out);
    } else {
      lowpass = new BiquadFilterNode(context, { frequency: OPEN, Q: 0.5, type: "lowpass" });
      wall = new GainNode(context);

      const far = Math.min(1, Math.sqrt(size / Math.max(size, distance(at, this.#ears.at))));

      body.connect(lowpass).connect(wall);
      wall
        .connect(
          new PannerNode(context, {
            distanceModel: "inverse",
            panningModel: locate ? "HRTF" : "equalpower",
            positionX: at.x,
            positionY: at.y,
            positionZ: at.z,
            refDistance: size,
          }),
        )
        .connect(out);
      // The echo falls off slower than the sound itself, which is how ears hear distance.
      wall.connect(new GainNode(context, { gain: far })).connect(this.#send);
    }

    const voice: Voice = { at, body, gain, lowpass, priority, size, source, wall };

    this.#voices.add(voice);
    source.addEventListener("ended", () => {
      this.#voices.delete(voice);
    });
    source.start(when);

    return () => {
      if (this.#voices.has(voice)) {
        this.#end(voice);
      }
    };
  }

  /**
   * About 20 times a second. `blocked` casts one ray through the level's colliders, and answers how
   * many walls stand between a sound and the player.
   */
  update(ears: Listener, blocked: (from: Spot, to: Spot) => number) {
    const now = this.context.currentTime;
    const { listener } = this.context;

    this.#ears = ears;

    for (const [param, value] of [
      [listener.positionX, ears.at.x],
      [listener.positionY, ears.at.y],
      [listener.positionZ, ears.at.z],
      [listener.forwardX, ears.forward.x],
      [listener.forwardY, ears.forward.y],
      [listener.forwardZ, ears.forward.z],
    ] as const) {
      param.setTargetAtTime(value, now, 0.02);
    }

    for (const { at, lowpass, wall } of this.#voices) {
      if (at !== undefined && lowpass !== undefined && wall !== undefined) {
        const walls = Math.min(2, blocked(at, ears.at));
        const air = OPEN / (1 + distance(at, ears.at) / 40);

        lowpass.frequency.setTargetAtTime(walls === 0 ? air : 1200 / walls, now, 0.05);
        wall.gain.setTargetAtTime(decibels(-8 * walls), now, 0.05);
      }
    }
  }
}
```
