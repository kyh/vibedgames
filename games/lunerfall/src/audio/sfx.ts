interface Tone {
  kind: "tone";
  freq: number;
  dur: number;
  type: OscillatorType;
  gain: number;
  slideTo?: number;
}

interface Noise {
  kind: "noise";
  dur: number;
  gain: number;
  filt: number;
  sweepTo?: number;
}

type Note = Tone | Noise;

export type SfxPriority = "routine" | "local" | "essential";

type Kind = SfxPriority | "music";

interface Bus {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
}

interface Phrase {
  kind: Kind;
  voices: Set<Voice>;
}

interface Voice {
  source: AudioScheduledSourceNode;
  nodes: AudioNode[];
  startsAt: number;
  phrase: Phrase;
  onEnded: () => void;
}

const SFX_LIMIT = 26;
const ROUTINE_LIMIT = 20;
const LOCAL_LIMIT = 23;
const MUSIC_LIMIT = 6;

const LIMIT_BY_KIND = {
  essential: SFX_LIMIT,
  local: LOCAL_LIMIT,
  music: MUSIC_LIMIT,
  routine: SFX_LIMIT,
} satisfies Record<Kind, number>;

const refuses = (kind: Kind, live: Record<Kind, number>, sfxCount: number, n: number) => {
  if (n > LIMIT_BY_KIND[kind]) {
    return true;
  }

  if (kind === "local") {
    return live.essential + n > LOCAL_LIMIT;
  }

  if (kind === "routine") {
    return live.routine + n > ROUTINE_LIMIT || sfxCount + n > SFX_LIMIT;
  }

  return false;
};

const jitter = (n: number) => 1 + (Math.random() - 0.5) * n;

const tone: (
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  slideTo?: number,
) => Tone = (freq, dur, type, gain, slideTo?) => ({ dur, freq, gain, kind: "tone", slideTo, type });

const noise: (dur: number, gain: number, filt: number, sweepTo?: number) => Noise = (
  dur,
  gain,
  filt,
  sweepTo?,
) => ({
  dur,
  filt,
  gain,
  kind: "noise",
  sweepTo,
});

const SOUND_KEY = "lunerfall:sound";

const storedSoundOn = () => {
  try {
    return localStorage.getItem(SOUND_KEY) === "1";
  } catch {
    return false;
  }
};

const storeSoundOn = (on: boolean) => {
  try {
    localStorage.setItem(SOUND_KEY, on ? "1" : "0");

    return true;
  } catch {
    return false;
  }
};

class Sfx {
  private bus: Bus | null = null;
  private transition: Promise<void> | null = null;
  private hasRun = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicGeneration = 0;
  private musicRequested = false;
  private step = 0;
  private muteIntent = !storedSoundOn();
  private paused = false;
  private readonly voices = new Set<Voice>();
  private readonly phrases: Phrase[] = [];
  private readonly noiseBuffers = new Map<number, AudioBuffer>();

  get muted() {
    return this.muteIntent;
  }

  set muted(next: boolean) {
    this.muteIntent = next;
    storeSoundOn(!next);
    this.applyIntent();
  }

  private get blocked() {
    return this.muteIntent || this.paused;
  }

  private setMaster() {
    if (!this.bus) {
      return;
    }

    const { ctx, master } = this.bus;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(this.blocked ? 0 : 0.5, ctx.currentTime);
  }

  private applyIntent() {
    this.setMaster();

    if (this.blocked) {
      this.stopMusic();

      for (const voice of this.voices) {
        this.release(voice, "stopped");
      }

      this.reconcileContext();
    } else if (this.bus || this.musicRequested) {
      this.ensure();
    }
  }

  private ensure() {
    if (this.blocked) {
      return null;
    }

    if (!this.bus) {
      if (!("AudioContext" in window)) {
        return null;
      }

      const AC = window.AudioContext;

      try {
        const ctx = new AC();
        const master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
        const music = ctx.createGain();
        music.gain.value = 0.32;
        music.connect(master);
        this.bus = { ctx, master, music };
      } catch {
        return null;
      }
    }

    this.reconcileContext();

    return this.bus.ctx.state === "running" && !this.transition ? this.bus : null;
  }

  private reconcileContext() {
    if (!this.bus || this.bus.ctx.state === "closed") {
      return;
    }

    this.setMaster();

    if (this.transition) {
      return;
    }

    const { ctx } = this.bus;
    const shouldRun = !this.blocked;

    if (ctx.state === (shouldRun ? "running" : "suspended")) {
      if (shouldRun) {
        this.hasRun = true;
      }

      this.syncMusic();

      return;
    }

    if (shouldRun && !this.hasRun && !window.navigator?.userActivation?.isActive) {
      return;
    }

    const operation = shouldRun ? ctx.resume() : ctx.suspend();
    this.transition = operation;
    this.stopMusic();

    const finish = () => {
      this.transition = null;

      if (ctx.state === "running") {
        this.hasRun = true;
      }

      if (shouldRun === !this.blocked) {
        this.syncMusic();
      } else {
        this.reconcileContext();
      }
    };

    const settle = async () => {
      await operation.catch(() => null);
      finish();
    };

    void settle();
  }

  unlock() {
    this.musicRequested = true;
    this.ensure();
  }

  toggleMute() {
    this.muted = !this.muted;
  }

  setPaused(next: boolean) {
    this.paused = next;
    this.applyIntent();
  }

  private release(voice: Voice, reason: "ended" | "stopped") {
    if (!this.voices.delete(voice)) {
      return;
    }

    voice.phrase.voices.delete(voice);

    if (voice.phrase.voices.size === 0) {
      const index = this.phrases.indexOf(voice.phrase);

      if (index !== -1) {
        this.phrases.splice(index, 1);
      }
    }

    voice.source.removeEventListener("ended", voice.onEnded);

    if (reason === "stopped") {
      voice.source.stop();
    }

    voice.source.disconnect();

    for (const node of voice.nodes) {
      node.disconnect();
    }
  }

  private stopPhrase(phrase: Phrase) {
    for (const voice of phrase.voices) {
      this.release(voice, "stopped");
    }
  }

  private play(notes: readonly Note[], kind: Kind = "routine") {
    if (notes.length === 0) {
      return;
    }

    const bus = this.ensure();

    if (!bus) {
      return;
    }

    const live = { essential: 0, local: 0, music: 0, routine: 0 } satisfies Record<Kind, number>;

    for (const voice of this.voices) {
      live[voice.phrase.kind] += 1;
    }

    const sfxCount = live.routine + live.local + live.essential;
    const limit = LIMIT_BY_KIND[kind];

    if (refuses(kind, live, sfxCount, notes.length)) {
      return;
    }

    let owned = kind === "music" ? live.music : sfxCount;

    while (owned + notes.length > limit) {
      const oldest = this.oldestRetirable(kind);

      if (!oldest) {
        return;
      }

      owned -= oldest.voices.size;
      this.stopPhrase(oldest);
    }

    const phrase: Phrase = { kind, voices: new Set() };
    this.phrases.push(phrase);
    const t = bus.ctx.currentTime;

    for (const note of notes) {
      this.schedule(bus, phrase, note, t);
    }
  }

  private oldestRetirable(kind: Kind) {
    if (kind === "music") {
      return this.phrases.find((p) => p.kind === "music");
    }

    return (
      this.phrases.find((p) => p.kind === "routine") ??
      this.phrases.find((p) => p.kind === "local") ??
      (kind === "essential" ? this.phrases.find((p) => p.kind === "essential") : undefined)
    );
  }

  private schedule(bus: Bus, phrase: Phrase, note: Note, t: number) {
    const { ctx } = bus;
    const gain = ctx.createGain();
    const nodes: AudioNode[] = [gain];
    let source: AudioScheduledSourceNode;

    if (note.kind === "tone") {
      const osc = ctx.createOscillator();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, t);

      if (note.slideTo !== undefined && note.slideTo !== 0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, note.slideTo), t + note.dur);
      }

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(note.gain, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
      osc.connect(gain);
      source = osc;
    } else {
      const bufferSource = ctx.createBufferSource();
      let buffer = this.noiseBuffers.get(note.dur);

      if (!buffer) {
        const length = Math.floor(ctx.sampleRate * note.dur);
        buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < length; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }

        this.noiseBuffers.set(note.dur, buffer);
      }

      bufferSource.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(note.filt, t);

      if (note.sweepTo !== undefined && note.sweepTo !== 0) {
        filter.frequency.exponentialRampToValueAtTime(note.sweepTo, t + note.dur);
      }

      gain.gain.setValueAtTime(note.gain, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
      bufferSource.connect(filter).connect(gain);
      nodes.push(filter);
      source = bufferSource;
    }

    gain.connect(phrase.kind === "music" ? bus.music : bus.master);

    const voice: Voice = {
      nodes,
      onEnded: () => {
        this.release(voice, "ended");
      },
      phrase,
      source,
      startsAt: t,
    };

    this.voices.add(voice);
    phrase.voices.add(voice);
    source.addEventListener("ended", voice.onEnded, { once: true });
    source.start(t);
    source.stop(t + note.dur + 0.02);
  }

  slash(priority: SfxPriority = "routine") {
    this.play([noise(0.12, 0.18, 2600 * jitter(0.2), 900)], priority);
  }
  hit(priority: SfxPriority = "routine") {
    this.play(
      [tone(180 * jitter(0.15), 0.1, "square", 0.16, 90), noise(0.07, 0.12, 1400)],
      priority,
    );
  }
  kill(priority: SfxPriority = "routine") {
    this.play([tone(140, 0.18, "square", 0.2, 60), noise(0.14, 0.16, 900, 300)], priority);
  }
  dash(priority: SfxPriority = "routine") {
    this.play([noise(0.18, 0.14, 700 * jitter(0.2), 2400)], priority);
  }
  jump(priority: SfxPriority = "routine") {
    this.play([tone(320 * jitter(0.1), 0.14, "sine", 0.12, 620)], priority);
  }
  hurt(priority: SfxPriority = "essential") {
    this.play([tone(300, 0.2, "sawtooth", 0.2, 90)], priority);
  }
  pickup(priority: SfxPriority = "routine") {
    this.play(
      [tone(660, 0.09, "triangle", 0.16, 990), tone(990, 0.12, "triangle", 0.12)],
      priority,
    );
  }
  boom(priority: SfxPriority = "routine") {
    this.play([tone(90, 0.4, "sine", 0.32, 38), noise(0.35, 0.24, 500, 120)], priority);
  }
  heal(priority: SfxPriority = "routine") {
    this.play([tone(520, 0.14, "sine", 0.14, 780), tone(780, 0.2, "sine", 0.12, 1040)], priority);
  }
  door(priority: SfxPriority = "routine") {
    this.play([tone(440, 0.18, "triangle", 0.12, 660)], priority);
  }
  shard(priority: SfxPriority = "local") {
    this.play([tone(1180 * jitter(0.12), 0.06, "triangle", 0.07, 1560)], priority);
  }
  rift(priority: SfxPriority = "routine") {
    this.play(
      [tone(110 * jitter(0.1), 0.5, "sawtooth", 0.07, 260), noise(0.4, 0.06, 400, 1500)],
      priority,
    );
  }
  spring(priority: SfxPriority = "local") {
    this.play([tone(240, 0.24, "sine", 0.18, 980), noise(0.12, 0.07, 1600, 3000)], priority);
  }
  dive(priority: SfxPriority = "local") {
    this.play([noise(0.22, 0.14, 2600, 500), tone(520, 0.2, "sine", 0.1, 140)], priority);
  }
  slam(priority: SfxPriority = "local") {
    this.play([tone(120, 0.28, "sine", 0.32, 40), noise(0.2, 0.22, 700, 160)], priority);
  }
  refuse(priority: SfxPriority = "local") {
    this.play([tone(150, 0.07, "square", 0.08, 120)], priority);
  }
  meteor(priority: SfxPriority = "essential") {
    this.play([tone(900, 1.3, "sine", 0.1, 150), noise(1.2, 0.08, 3200, 500)], priority);
  }
  nightfall(priority: SfxPriority = "essential") {
    this.play(
      [tone(98, 1.1, "sawtooth", 0.16, 65), tone(147, 1.1, "triangle", 0.14, 98)],
      priority,
    );
  }
  dawn(priority: SfxPriority = "essential") {
    this.play(
      [
        tone(392, 0.5, "triangle", 0.12, 523),
        tone(523, 0.7, "sine", 0.12, 784),
        tone(784, 1, "sine", 0.08, 1047),
      ],
      priority,
    );
  }
  select(priority: SfxPriority = "routine") {
    this.play([tone(560 * jitter(0.05), 0.07, "square", 0.1, 720)], priority);
  }
  die(priority: SfxPriority = "essential") {
    this.play([tone(260, 0.6, "sawtooth", 0.26, 60), noise(0.5, 0.18, 400, 100)], priority);
  }
  downed(priority: SfxPriority = "essential") {
    this.play([tone(220, 0.5, "sawtooth", 0.24, 55), noise(0.4, 0.16, 500, 120)], priority);
  }
  revive(priority: SfxPriority = "essential") {
    this.play(
      [
        tone(440, 0.12, "triangle", 0.14, 660),
        tone(660, 0.18, "triangle", 0.12, 990),
        tone(990, 0.24, "sine", 0.1, 1320),
      ],
      priority,
    );
  }
  bossRoar(priority: SfxPriority = "essential") {
    this.play([tone(70, 0.7, "sawtooth", 0.34, 44), noise(0.6, 0.22, 300, 90)], priority);
  }

  private stopMusic() {
    this.musicGeneration += 1;

    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
    }

    this.musicTimer = null;
  }

  private syncMusic() {
    const ready =
      !this.blocked && this.musicRequested && this.bus?.ctx.state === "running" && !this.transition;

    if (!ready) {
      this.stopMusic();

      return;
    }

    if (this.musicTimer !== null) {
      return;
    }

    this.musicGeneration += 1;
    const generation = this.musicGeneration;
    this.musicTimer = setInterval(() => {
      if (generation === this.musicGeneration) {
        this.musicTick();
      }
    }, 200);
  }

  private musicTick() {
    if (!this.ensure()) {
      return;
    }

    const bass = [55, 82.4, 61.7, 73.4];
    const i = this.step % 16;
    const notes: Note[] = [];

    if (i % 4 === 0) {
      notes.push(tone(90, 0.16, "sine", 0.5, 40));
    }

    if (i % 8 === 0) {
      const root = bass[Math.floor(this.step / 8) % bass.length] ?? 55;
      notes.push(tone(root, 1.4, "triangle", 0.4), tone(root * 1.5, 1.2, "sine", 0.18));
    }

    if (i === 6 || i === 12) {
      notes.push(tone(880 * jitter(0.02), 0.12, "sine", 0.1));
    }

    this.play(notes, "music");
    this.step += 1;
  }
}

export const sfx = new Sfx();
