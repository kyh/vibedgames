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

/**
 * One on-screen stick. A gamepad has as many as the game lists, and the game
 * decides what each one does. A stick floats by default: its base appears where
 * the finger lands and stays there until the finger lifts. Give it a `position`
 * to keep it at one spot. Distances are screen-space px.
 */
export interface StickOptions {
  /** Stable id you read back with `getStick(id)`. */
  id: string;
  /** Drag distance that maps to full magnitude (1.0). Default 64. */
  radius?: number;
  /** No magnitude / no aim within this drag — a parked finger doesn't jitter
   *  the heading, and a release that never left it is a tap. Default 8. */
  deadZone?: number;
  /** Radius of the ring that is drawn. Default: `radius`. */
  baseRadius?: number;
  /** Radius of the knob that is drawn. Default 26. */
  knobRadius?: number;
  /** Multiplies every size above, e.g. to grow the stick on a tablet. */
  scale?: (viewport: Viewport) => number;
  /** Keep the stick at this spot: it is always drawn there, and only a touch
   *  inside its ring (or `region`) takes it. The drag still counts from where
   *  the finger landed, so an off-centre touch never lurches. */
  position?: (viewport: Viewport) => Vec2;
  /**
   * Where a touch may take this stick. Return false over your buttons so a
   * finger that misses one by a few px does nothing, instead of silently
   * becoming a movement input. Default: anywhere, or inside the ring when the
   * stick has a `position`.
   */
  region?: (point: Vec2, viewport: Viewport) => boolean;
  /** Where a faint floating stick is drawn until the player first drags it, so
   *  they can see it exists. Return null, or pass `false`, for no hint.
   *  Default: the bottom-left corner for the first stick, if its `region`
   *  reaches there, and none for the others. */
  hint?: false | ((viewport: Viewport) => Vec2 | null);
  /** Optional glyph/text drawn on the knob. */
  label?: string;
}

/** A button on the virtual gamepad. */
export interface ButtonOptions {
  /** Stable id you read back with `isButtonDown(id)`. */
  id: string;
  /** Fixed on-screen button: resolves a center given the current viewport, so
   *  the button re-anchors on resize. Omit `position` to make this a "rest"
   *  button that captures ANY touch not on a stick or another fixed button
   *  (the "any other finger fires" model). */
  position?: (viewport: Viewport) => Vec2;
  /** Hit-test + render radius for a fixed button. Ignored by rest buttons. */
  radius?: number;
  /** Optional glyph/label a custom renderer may draw. */
  label?: string;
}

export interface VirtualGamepadOptions {
  /** Any number of sticks. A touch takes the first free one whose region holds
   *  it, in this order. Default: one floating stick, `"move"`. `[]` for none. */
  sticks?: StickOptions[];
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

/** A read-only snapshot of a stick. Fields collapse to 0 when idle. */
export interface StickState {
  /** A finger is on the stick. */
  active: boolean;
  /** Where the finger landed: the drag is measured from here. */
  anchorX: number;
  anchorY: number;
  /** Current finger position. */
  curX: number;
  curY: number;
  /** Current minus anchor. */
  dx: number;
  dy: number;
  /** Drag distance from the anchor, which can go past `radius`. */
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

/** A reading of an on-screen stick. */
export interface TouchStickState extends StickState {
  /** This touch has left the dead zone at some point. A release with `dragged`
   *  false is a tap; `dragged` and back `inDeadZone` is a change of mind. */
  dragged: boolean;
  /** How far the finger moved since the previous `nextFrame()`. Turn a camera
   *  by this rather than by the deflection. It still reports the last stretch
   *  on the frame the finger lifts. */
  travelX: number;
  travelY: number;
}

/** Where and how large to draw a stick, for renderers. */
export interface StickLayout {
  id: string;
  /** Centre of the base. */
  x: number;
  y: number;
  /** Farthest the knob sits from the centre. */
  radius: number;
  /** Radius of the ring to draw. */
  baseRadius: number;
  deadZone: number;
  /** Centre of the knob. */
  knobX: number;
  knobY: number;
  knobRadius: number;
  /** A finger holds it. False means a hint or a resting fixed stick: draw it
   *  fainter. */
  active: boolean;
  label?: string;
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
}

/** Four-way snapped direction (screen-space: +y is down). */
export type Dir4 = "up" | "down" | "left" | "right";

/** Eight-way snapped direction. */
export type Dir8 = Dir4 | "up-left" | "up-right" | "down-left" | "down-right";
