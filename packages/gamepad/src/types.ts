/** A 2D point / vector in screen-space pixels. */
export interface Vec2 {
  x: number;
  y: number;
}

/** Device safe-area insets (notch / home indicator), screen-space px. */
export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Current canvas size + safe-area insets, used to re-anchor fixed buttons on
 *  resize. Position resolvers should keep bottom/side-anchored buttons clear
 *  of `inset` (zeros on devices without notches). */
export interface Viewport {
  width: number;
  height: number;
  inset: Inset;
}

/** When the overlay is shown: pre-shown on coarse-pointer devices so the stick
 *  and buttons are discoverable (default), after the first touch, or always. */
export type VisibilityPolicy = "touch" | "coarse" | "always";

/** Tuning for the floating analog stick. It appears where the thumb lands, and
 *  past its edge the base slides along with the thumb, so turning back is always
 *  a short move. All distances are screen-space px. */
export interface StickOptions {
  /** Drag distance from the anchor that maps to full magnitude (1.0). */
  radius?: number;
  /** No magnitude / no aim within this drag of the anchor — a parked thumb
   *  doesn't jitter the heading. */
  deadZone?: number;
  /** Visual knob (inner puck) radius, used by renderers. */
  knobRadius?: number;
  /**
   * Where a touch is allowed to anchor the floating stick, in screen-space px.
   * Return false over the action cluster so a thumb that reaches for a button
   * and misses it by a few px does nothing, instead of silently becoming a
   * movement input. Default: anywhere.
   */
  region?: (point: Vec2, viewport: Viewport) => boolean;
  /** Keep the base where the thumb landed instead of sliding it along.
   *  Default false. */
  locked?: boolean;
  /** Where a faint stick is drawn until the player first drags it, so they can
   *  see it exists; after that it shows only under a thumb. Default: the
   *  bottom-left corner, clear of the safe area. `false` draws no hint. */
  hint?: false | ((viewport: Viewport) => Vec2);
}

/** A button on the virtual gamepad. */
export interface ButtonOptions {
  /** Stable id you read back with `isButtonDown(id)`. */
  id: string;
  /** Fixed on-screen button: resolves a center given the current viewport, so
   *  the button re-anchors on resize. Omit `position` to make this a "rest"
   *  button that captures ANY touch not on the stick or another fixed button
   *  (the "any other finger fires" model). */
  position?: (viewport: Viewport) => Vec2;
  /** Hit-test + render radius for a fixed button. Ignored by rest buttons. */
  radius?: number;
  /** Optional glyph/label a custom renderer may draw. */
  label?: string;
  /**
   * Make a fixed button an aim stick (twin-stick shooters, drag-to-aim
   * abilities): the finger that presses it drags out a direction from the
   * button's centre, read live with `getAim(id)` and, the frame the finger
   * lifts, with `releasedAim(id)`. A release inside the dead zone is a tap —
   * the game's cue to auto-aim. `true` takes the defaults.
   */
  aim?: boolean | AimOptions;
}

/** Tuning for an aim button. Distances are screen-space px. */
export interface AimOptions {
  /** Drag distance that maps to full magnitude (1.0). Default 72. */
  radius?: number;
  /** A drag shorter than this is a tap: no direction. Default 14. */
  deadZone?: number;
}

/** A read-only snapshot of an aim button's drag. Fields collapse to 0 when idle. */
export interface AimState {
  /** A finger is holding the button. */
  active: boolean;
  /** Drag from where the finger landed on the button. */
  dx: number;
  dy: number;
  distance: number;
  /** `atan2(dy, dx)`, screen-space y-down; 0 idle. */
  angle: number;
  /** 0–1 after the dead zone, clamped at `radius`. */
  magnitude: number;
  /** Within the dead zone: a tap, not an aim. */
  inDeadZone: boolean;
}

export interface VirtualGamepadOptions {
  /** Floating analog stick config, or `false` to disable the stick entirely. */
  stick?: StickOptions | false;
  /** Action buttons (fixed or "rest"). Evaluated in order on each touch — put
   *  the most specific fixed buttons first; a "rest" button (if any) is the
   *  fallback for touches that hit nothing else. */
  buttons?: ButtonOptions[];
  /** Edge callback the first frame a button goes from up→down (e.g. place a
   *  bomb on tap). For held input, read `isButtonDown` each frame instead. */
  onButtonDown?: (id: string) => void;
  /** Edge callback when the last finger leaves a button (down→up). */
  onButtonUp?: (id: string) => void;
}

/** A read-only snapshot of the stick. Fields collapse to 0 when idle. */
export interface StickState {
  /** A finger is on the stick. */
  active: boolean;
  /** Centre of the stick's base: where the finger landed, moved along when the
   *  thumb went past the edge (see `StickOptions.locked`). */
  anchorX: number;
  anchorY: number;
  /** Current finger position. */
  curX: number;
  curY: number;
  /** Current minus anchor. */
  dx: number;
  dy: number;
  /** Drag distance from the anchor: `radius` at most, unless `locked`. */
  distance: number;
  /** Drag heading in radians (`atan2(dy, dx)`, screen-space y-down); 0 idle. */
  angle: number;
  /** 0–1 thrust after the dead zone, clamped at `radius`. */
  magnitude: number;
  /** Drag is within the dead zone — don't re-aim or thrust this frame. */
  inDeadZone: boolean;
  /** The steadied direction `stickDirection4` reads. */
  dir4: Dir4 | null;
  /** The steadied direction `stickDirection8` reads. */
  dir8: Dir8 | null;
}

/** Where and how large to draw the stick, for renderers. */
export interface StickLayout {
  /** Centre of the base. */
  x: number;
  y: number;
  radius: number;
  deadZone: number;
  /** Centre of the knob, kept inside the base. */
  knobX: number;
  knobY: number;
  knobRadius: number;
  /** A thumb holds it. False means this is the hint: draw it fainter. */
  active: boolean;
}

/** Resolved button geometry + state, for renderers. */
export interface ButtonLayout {
  id: string;
  /** Center (0,0 for rest buttons, which have no fixed position). */
  x: number;
  y: number;
  radius: number;
  label?: string;
  pressed: boolean;
  /** Rest buttons have no fixed position — renderers skip them. */
  rest: boolean;
  /** Aim buttons: their drag radius and the live drag, for drawing the knob. */
  aim?: { radius: number; dx: number; dy: number; active: boolean };
}

/** Four-way snapped direction (screen-space: +y is down). */
export type Dir4 = "up" | "down" | "left" | "right";

/** Eight-way snapped direction. */
export type Dir8 = Dir4 | "up-left" | "up-right" | "down-left" | "down-right";
