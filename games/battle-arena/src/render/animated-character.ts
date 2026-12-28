import * as THREE from "three";
import type { ModelLibrary } from "./models.ts";
import { isMesh } from "./mesh.ts";

const RIG_LARGE_FALLBACK = new Map<string, string>(
  Object.entries({
    Death_B: "Death_A",
    Dodge_Backward: "Dodge_Backwards",
    Hit_B: "Hit_A",
    Idle_B: "Idle_A",
    Interact: "Idle_A",
    Jump_Full_Long: "Dodge_Forward",
    Jump_Full_Short: "Dodge_Forward",
    Melee_1H_Attack_Chop: "Melee_1H_Slash",
    Melee_1H_Attack_Jump_Chop: "Melee_1H_Slash",
    Melee_1H_Attack_Slice_Diagonal: "Melee_1H_Slash",
    Melee_1H_Attack_Slice_Horizontal: "Melee_1H_Slash",
    Melee_1H_Attack_Stab: "Melee_1H_Stab",
    Melee_2H_Attack_Chop: "Melee_2H_Attack",
    Melee_2H_Attack_Slice: "Melee_2H_Attack",
    Melee_2H_Attack_Spin: "Melee_2H_Slam",
    Melee_2H_Attack_Spinning: "Melee_2H_Slam",
    Melee_2H_Attack_Stab: "Melee_2H_Attack",
    Melee_Unarmed_Attack_Kick: "Melee_Unarmed_Kick",
    Melee_Unarmed_Attack_Punch_A: "Melee_Unarmed_Punch",
    Ranged_Magic_Shoot: "Melee_2H_Attack",
    Ranged_Magic_Spellcasting: "Melee_2H_Attack",
    Running_B: "Running_A",
    Skeletons_Idle: "Idle_B",
    Skeletons_Spawn_Ground: "Idle_B",
    Skeletons_Taunt: "Flexing",
    Spawn_Air: "Idle_A",
    Spawn_Ground: "Idle_A",
    Throw: "Melee_2H_Attack",
    Use_Item: "Melee_Block",
    Walking_B: "Walking_A",
    Walking_C: "Walking_A",
  } satisfies Record<string, string>),
);

export interface PlayOpts {
  fade?: number;
  loop?: boolean;
  /** Playback rate multiplier. */
  timeScale?: number;
  /** Authored clip seconds already elapsed when an accepted snapshot arrives. */
  offset?: number;
}

const FALLBACK_IDLE = "Idle_B";

interface Leaving {
  action: THREE.AnimationAction;
  from: number;
}

/** Wraps one character instance + its mixer; crossfades named clips. */
export class AnimatedCharacter {
  readonly root: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<
    THREE.AnimationClip,
    { first: THREE.AnimationAction; second: THREE.AnimationAction | null }
  >();
  private current: THREE.AnimationAction | null = null;
  private currentName = "";
  private leaving: Leaving[] = [];
  private fade = 0;
  private faded = 0;

  private readonly lib: ModelLibrary;
  private readonly clipPrefix: string;

  constructor(lib: ModelLibrary, modelName: string, clipPrefix = "") {
    this.lib = lib;
    this.clipPrefix = clipPrefix;
    this.root = lib.instance(modelName);
    this.mixer = new THREE.AnimationMixer(this.root);
  }

  get playing() {
    return this.currentName;
  }

  private resolveClip(clipName: string) {
    return (
      this.lib.getClip(this.clipPrefix + clipName) ??
      (this.clipPrefix
        ? this.lib.getClip(this.clipPrefix + (RIG_LARGE_FALLBACK.get(clipName) ?? ""))
        : this.lib.getClip(clipName))
    );
  }

  /** Duration (seconds) of a resolved clip, or 0 if it isn't loaded. Used to
   *  size one-shot windows so a swing/cast always plays through its strike. */
  clipDuration(clipName: string) {
    return this.resolveClip(clipName)?.duration ?? 0;
  }

  private action(clipName: string) {
    const clip = this.resolveClip(clipName);

    if (!clip) {
      return null;
    }

    let pair = this.actions.get(clip);

    if (!pair) {
      pair = { first: this.mixer.clipAction(clip), second: null };
      this.actions.set(clip, pair);
    }

    const { first } = pair;

    if (first !== this.current && !this.leaving.some((l) => l.action === first)) {
      return first;
    }

    if (!pair.second) {
      const alternate = new THREE.AnimationClip(
        clip.name,
        clip.duration,
        clip.tracks,
        clip.blendMode,
      );

      pair.second = this.mixer.clipAction(alternate);
    }

    return pair.second === this.current ? first : pair.second;
  }

  /** Crossfade to a clip. No-op if already the current clip (unless one-shot). */
  play(clipName: string, opts: PlayOpts = {}) {
    const { fade = 0.2, loop = true, timeScale = 1, offset = 0 } = opts;

    if (this.currentName === clipName && loop) {
      return;
    }

    const next = this.action(clipName);

    if (!next) {
      if (clipName !== FALLBACK_IDLE && this.resolveClip(FALLBACK_IDLE)) {
        this.play(FALLBACK_IDLE, { fade, loop: true });
      }

      return;
    }

    this.leaving = this.leaving.filter((l) => l.action !== next);

    if (this.current && this.current !== next) {
      this.leaving.push({ action: this.current, from: 0 });
    }

    for (const l of this.leaving) {
      l.from = l.action.getEffectiveWeight();
    }

    next.reset();
    next.enabled = true;
    next.setEffectiveTimeScale(timeScale);
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = true;
    next.time = Math.max(0, Math.min(next.getClip().duration, offset));
    next.play();

    this.current = next;
    this.currentName = clipName;
    this.fade = this.leaving.length > 0 ? fade : 0;
    this.faded = 0;
    this.mix();
  }

  private mix() {
    const into = this.faded < this.fade ? this.faded / this.fade : 1;
    let out = 0;

    for (const l of this.leaving) {
      out += l.from;
    }

    for (const l of this.leaving) {
      l.action.setEffectiveWeight(into < 1 && out > 0 ? (l.from / out) * (1 - into) : 0);
    }

    this.current?.setEffectiveWeight(out > 0 ? into : 1);

    if (into >= 1) {
      for (const l of this.leaving) {
        l.action.stop();
      }

      this.leaving.length = 0;
    }
  }

  /** Fire a one-shot (attack/cast/hit) then resolve when it finishes. */
  playOnce(clipName: string, opts: PlayOpts = {}) {
    this.play(clipName, { ...opts, loop: false });
  }

  /** Live playback-rate control for the current action (viewer speed slider —
   *  play()'s timeScale only applies at clip start). */
  setTimeScale(s: number) {
    this.current?.setEffectiveTimeScale(s);
  }

  /** Put `clipName` at `time` seconds, if it is still the clip that plays. */
  seek(clipName: string, time: number) {
    if (this.current && this.currentName === clipName) {
      this.current.time = Math.min(this.current.getClip().duration, time);
    }
  }

  /** Attach an object to a named bone (e.g. "handslot.r") so it follows the
   *  hand through animations. Matches on a normalized name because GLTFLoader
   *  strips reserved chars (handslot.r → handslotr). Returns false if not found. */
  attach(obj: THREE.Object3D, boneName: string) {
    const key = boneName.replaceAll(/[^a-z0-9]/giu, "").toLowerCase();
    const found: THREE.Object3D[] = [];
    this.root.traverse((o) => {
      if (o.name.replaceAll(/[^a-z0-9]/giu, "").toLowerCase() === key) {
        found.push(o);
      }
    });
    const [bone] = found;

    if (!bone) {
      return false;
    }

    obj.traverse((c) => {
      if (isMesh(c)) {
        c.castShadow = true;
        c.frustumCulled = false;
      }
    });
    bone.add(obj);

    return true;
  }

  sampleClip(name: string, seconds: number) {
    if (this.currentName !== name || this.current?.loop !== THREE.LoopOnce) {
      this.playOnce(name, { fade: 0 });
    }

    if (this.current) {
      this.current.time = seconds;
      this.mixer.update(0);
      this.root.updateMatrixWorld(true);
    }
  }
  update(dt: number) {
    if (this.leaving.length > 0) {
      this.faded += dt;
      this.mix();
    }

    this.mixer.update(dt);
  }

  dispose() {
    this.root.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) {
        o.skeleton.dispose();
      }
    });

    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
    this.current = null;
    this.leaving.length = 0;
  }
}
