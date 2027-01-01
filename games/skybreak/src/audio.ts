import { createMuteSetting } from "@repo/embed";
import type { CombatEvent } from "./types.ts";

const effects = ["pick", "swipe", "smack", "theme"] as const;

type Sample = (typeof effects)[number];

let context: AudioContext | undefined;
let master: GainNode | undefined;
let current: AudioBufferSourceNode | null = null;
const buffers = new Map<Sample, AudioBuffer>();
let fighting = false;
let quiet = false;
const sound = createMuteSetting("skybreak");
export const isMuted = sound.get;

const mix = () => {
  if (!context || !master) {
    return;
  }

  const volume = quiet ? 0.17 : 0.8;
  master.gain.setTargetAtTime(
    isMuted() || document.hidden ? 0 : volume,
    context.currentTime,
    0.025,
  );
};

const play = (name: Sample, gain: number, rate = 1) => {
  const buffer = buffers.get(name);

  if (!context || !master || !buffer) {
    return null;
  }

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const volume = context.createGain();
  volume.gain.value = gain;
  source.connect(volume).connect(master);
  source.loop = name === "theme";
  source.start();

  return source;
};

export const battleAudio = (active: boolean, paused = false) => {
  fighting = active;
  quiet = paused;
  mix();

  if (!active && current) {
    current.stop();
    current = null;
  }

  if (active && !current) {
    current = play("theme", 0.29);
  }
};

const loadSample = async (audio: AudioContext, name: Sample) => {
  try {
    const r = await fetch(`./sound/${name}.mp3`);
    buffers.set(name, await audio.decodeAudioData(await r.arrayBuffer()));

    if (name === "theme" && fighting) {
      battleAudio(true, quiet);
    }
  } catch {
    buffers.delete(name);
  }
};

export const unlock = () => {
  if (!("AudioContext" in window)) {
    return;
  }

  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.connect(context.destination);
    mix();
    document.addEventListener("visibilitychange", mix);

    for (const name of effects) {
      void loadSample(context, name);
    }
  }

  if (context.state === "suspended") {
    void context.resume();
  }
};

export const toggleMute = () => {
  sound.set(!isMuted());
  mix();
};

export const select = (press = true) => {
  play("pick", press ? 0.85 : 0.35, press ? 1 : 1.28);
};

export const cue = (event: CombatEvent) => {
  switch (event.type) {
    case "block": {
      play("pick", 0.9, 0.78);
      play("smack", 0.5, 1.7);
      break;
    }

    case "break": {
      play("pick", 1.1, 0.48);
      play("smack", 1, 0.65);
      break;
    }

    case "smash":
    case "grab": {
      play("swipe", 0.68, event.type === "smash" ? 0.63 : 1.35);
      break;
    }

    case "hit": {
      play("smack", 1.1, 1.13 - (event.power ?? 0.3) * 0.44);
      break;
    }

    case "ko": {
      play("swipe", 1, 0.45);
      play("smack", 1, 0.4);
      break;
    }

    case "recovery":
    case "special": {
      play("swipe", 0.96, 0.78);
      break;
    }

    case "swing": {
      play("swipe", 0.58, 1.1 + Math.random() * 0.17);
      break;
    }

    case "jump":
    case "dodge": {
      play("swipe", 0.27, 1.6);
      break;
    }

    case "respawn": {
      play("pick", 0.62, 0.9);
      break;
    }

    case "land": {
      play("smack", 0.16, 0.74);
      break;
    }

    default: {
      break;
    }
  }
};
