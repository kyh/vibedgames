import { BASE, rampCss } from "../pixel/palette.ts";
import type { AttackKind } from "../sim/kinds.ts";
import type { SpecialKind } from "../sim/specials.ts";
import { DIM, Dial, EDGE, HAZARD, INK, PLATE, SOCKET, rgbOf } from "./dial.ts";
import type { Rgb } from "./dial.ts";
import { ATTACK_ICONS, BOOST_ICON, EMPTY_ICON, SPECIAL_ICONS } from "./icons.ts";
import { SPECIAL_RAMP } from "./props.ts";

/** A round control on the page: its centre and radius in page pixels. */
export interface PadSpot {
  x: number;
  y: number;
  radius: number;
}

/** The thumb stick under a thumb, or the faint hint of it before first use. */
export interface PadStick {
  x: number;
  y: number;
  radius: number;
  knobX: number;
  knobY: number;
  knobRadius: number;
  active: boolean;
}

/** Where the touch controls sit. Null docks the cluster at the foot of the page. */
export interface PadLayout {
  attack: PadSpot;
  boost: PadSpot;
  special: PadSpot;
  stick: PadStick | null;
}

export interface PadFrame {
  /** 0 just fired … 1 ready again. */
  attack: number;
  attackKind: AttackKind;
  /** Boost in the tank, 0–1, and whether there is enough to light it. */
  boost: number;
  canBoost: boolean;
  boosting: boolean;
  special: SpecialKind | "";
  held: { attack: boolean; boost: boolean; special: boolean };
  layout: PadLayout | null;
}

const STEPS = 40;
const FLASH_MS = 140;
const DOCK_BIG = 36;
const DOCK_SMALL = 30;
const DOCK_GAP = 5;
const HOLLOW: Rgb = [74, 72, 90];
const DOCK_FOOT = 8;

const sizeOf = (spot: PadSpot | undefined, dock: number, unit: number) =>
  spot ? Math.max(12, Math.round((spot.radius * 2) / unit)) : dock;

/**
 * The action cluster: the attack with its cooldown swept round the face, the
 * boost with its tank as a ring, and the special in hand. On a touch screen
 * these are the buttons under the thumb; elsewhere they dock at the foot of
 * the page.
 */
export class PadView {
  private readonly root: HTMLElement;
  private readonly attack: Dial;
  private readonly boost: Dial;
  private readonly special: Dial;
  private readonly base: Dial;
  private readonly knob: Dial;
  private readonly icons = new Map<SpecialKind, Rgb>();
  private tint: Rgb = [24, 191, 180];
  private tintKey = "";
  private wasReady = true;
  private flashUntil = 0;
  private held: SpecialKind | "" = "";

  constructor(root: HTMLElement) {
    this.root = root;
    this.base = new Dial(root, "base");
    this.knob = new Dial(root, "knob");
    this.boost = new Dial(root, "boost");
    this.special = new Dial(root, "special");
    this.attack = new Dial(root, "attack");
  }

  setTint(css: string) {
    this.tint = rgbOf(css);
    this.tintKey = css;
  }

  /** `unit` is one art pixel in page pixels. */
  draw(frame: PadFrame, unit: number, now: number) {
    const { layout } = frame;
    this.drawAttack(frame, sizeOf(layout?.attack, DOCK_BIG, unit), now);
    this.drawBoost(frame, sizeOf(layout?.boost, DOCK_SMALL, unit), now);
    this.drawSpecial(frame, sizeOf(layout?.special, DOCK_SMALL, unit));
    this.root.dataset.dock = layout ? "0" : "1";

    if (layout) {
      this.attack.place(layout.attack.x, layout.attack.y, unit, true);
      this.boost.place(layout.boost.x, layout.boost.y, unit, true);
      this.special.place(layout.special.x, layout.special.y, unit, true);
    } else {
      const wide = window.innerWidth;
      const y = window.innerHeight - (DOCK_FOOT + DOCK_BIG / 2) * unit;
      const low = y + ((DOCK_BIG - DOCK_SMALL) / 2) * unit;
      const step = (DOCK_BIG / 2 + DOCK_GAP + DOCK_SMALL / 2) * unit;
      this.attack.place(wide / 2, y, unit, true);
      this.boost.place(wide / 2 - step, low, unit, true);
      this.special.place(wide / 2 + step, low, unit, true);
    }

    this.drawStick(layout?.stick ?? null, unit);
  }

  private drawAttack(frame: PadFrame, size: number, now: number) {
    const ready = frame.attack >= 1;

    if (ready && !this.wasReady) {
      this.flashUntil = now + FLASH_MS;
      this.attack.pop();
    }

    this.wasReady = ready;
    const flash = now < this.flashUntil;
    const sweep = ready ? 1 : Math.floor(frame.attack * STEPS) / STEPS;
    this.attack.draw(
      {
        flash,
        gauge: -1,
        gaugeOn: INK,
        icon: ATTACK_ICONS[frame.attackKind],
        iconRgb: ready ? INK : DIM,
        plate: PLATE,
        pressed: frame.held.attack,
        rim: ready ? HAZARD : EDGE,
        size,
        sweep,
      },
      `${frame.attackKind}:${sweep}:${flash ? 1 : 0}:${frame.held.attack ? 1 : 0}`,
    );
  }

  private drawBoost(frame: PadFrame, size: number, now: number) {
    const tank = Math.round(frame.boost * STEPS) / STEPS;
    const burn = frame.boosting && Math.floor(now / 70) % 2 === 0;
    const lit = burn ? INK : this.tint;
    this.boost.draw(
      {
        flash: false,
        gauge: tank,
        gaugeOn: frame.canBoost ? lit : DIM,
        icon: BOOST_ICON,
        iconRgb: frame.canBoost ? INK : DIM,
        plate: PLATE,
        pressed: frame.held.boost,
        rim: EDGE,
        size,
        sweep: 1,
      },
      `${tank}:${frame.canBoost ? 1 : 0}:${burn ? 1 : 0}:${frame.held.boost ? 1 : 0}:${this.tintKey}`,
    );
  }

  private drawSpecial(frame: PadFrame, size: number) {
    const { special } = frame;

    if (special !== this.held) {
      if (special !== "") {
        this.special.pop();
      }

      this.held = special;
    }

    const empty = special === "";
    this.special.draw(
      {
        flash: false,
        gauge: -1,
        gaugeOn: INK,
        icon: empty ? EMPTY_ICON : SPECIAL_ICONS[special],
        iconRgb: empty ? HOLLOW : this.iconTone(special),
        plate: empty ? SOCKET : PLATE,
        pressed: frame.held.special,
        rim: empty ? EDGE : INK,
        size,
        sweep: 1,
      },
      `${special}:${frame.held.special ? 1 : 0}`,
    );
  }

  private drawStick(stick: PadStick | null, unit: number) {
    if (stick) {
      const fade = stick.active ? 1 : 0.5;
      const key = stick.active ? "held" : "hint";
      this.base.ring(Math.round((stick.radius * 2) / unit), INK, 26 * fade, key);
      this.knob.ring(
        Math.round((stick.knobRadius * 2) / unit),
        this.tint,
        150 * fade,
        `${this.tintKey}:${key}`,
      );
      this.base.place(stick.x, stick.y, unit, true);
      this.knob.place(stick.knobX, stick.knobY, unit, true);
    } else {
      this.base.place(0, 0, unit, false);
      this.knob.place(0, 0, unit, false);
    }
  }

  private iconTone(special: SpecialKind) {
    let tone = this.icons.get(special);

    if (!tone) {
      tone = rgbOf(rampCss(SPECIAL_RAMP[special], BASE + 2));
      this.icons.set(special, tone);
    }

    return tone;
  }
}
