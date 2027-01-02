import { NO_DIRECTION, steadyDirections } from "./direction.ts";
import type { SteadyDirections } from "./direction.ts";
import type { StickLayout, StickOptions, TouchStickState, Vec2, Viewport } from "./types.ts";

const HINT_MARGIN = 0.6;

const IDLE: TouchStickState = {
  active: false,
  anchorX: 0,
  anchorY: 0,
  angle: 0,
  curX: 0,
  curY: 0,
  ...NO_DIRECTION,
  distance: 0,
  dragged: false,
  dx: 0,
  dy: 0,
  inDeadZone: true,
  magnitude: 0,
  travelX: 0,
  travelY: 0,
};

interface Sizes {
  radius: number;
  deadZone: number;
  baseRadius: number;
  knobRadius: number;
}

interface Hold {
  pointerId: number;
  anchor: Vec2;
  cur: Vec2;
  sizes: Sizes;
  dragged: boolean;
  steady: SteadyDirections;
}

const read = ({ anchor, cur, dragged, sizes, steady }: Hold) => {
  const dx = cur.x - anchor.x;
  const dy = cur.y - anchor.y;
  const distance = Math.hypot(dx, dy);
  const span = Math.max(1, sizes.radius - sizes.deadZone);

  return {
    active: true,
    anchorX: anchor.x,
    anchorY: anchor.y,
    angle: Math.atan2(dy, dx),
    curX: cur.x,
    curY: cur.y,
    ...steady,
    distance,
    dragged,
    dx,
    dy,
    inDeadZone: distance <= sizes.deadZone,
    magnitude: Math.min(1, Math.max(0, (distance - sizes.deadZone) / span)),
  };
};

const cornerHint = ({ height, inset }: Viewport, radius: number) => {
  const edge = radius * (1 + HINT_MARGIN);

  return { x: inset.left + edge, y: height - inset.bottom - edge };
};

/** An idle reading, for an id no stick has. */
export const idleStick = () => ({ ...IDLE });

/** One on-screen stick: which touches it takes, what the finger on it is doing,
 *  and where to draw it. {@link VirtualGamepad} owns a list of these. */
export class TouchStick {
  readonly id: string;
  private readonly options: StickOptions;
  private readonly cornerHinted: boolean;
  private hold: Hold | null = null;
  private used = false;
  private travel: Vec2 = { x: 0, y: 0 };
  private frameTravel: Vec2 = { x: 0, y: 0 };
  private lifted: Hold | null = null;
  private frameLifted: Hold | null = null;

  constructor(options: StickOptions, cornerHinted: boolean) {
    this.id = options.id;
    this.options = options;
    this.cornerHinted = cornerHinted;
  }

  accepts(point: Vec2, viewport: Viewport) {
    if (this.hold) {
      return false;
    }

    const { position, region } = this.options;

    if (region) {
      return region(point, viewport);
    }

    if (!position) {
      return true;
    }

    const at = position(viewport);

    return Math.hypot(point.x - at.x, point.y - at.y) <= this.sizes(viewport).baseRadius;
  }

  press(pointerId: number, point: Vec2, viewport: Viewport) {
    this.hold = {
      anchor: { ...point },
      cur: { ...point },
      dragged: false,
      pointerId,
      sizes: this.sizes(viewport),
      steady: NO_DIRECTION,
    };
  }

  drag(x: number, y: number) {
    const { hold } = this;

    if (!hold) {
      return;
    }

    this.travel.x += x - hold.cur.x;
    this.travel.y += y - hold.cur.y;
    hold.cur = { x, y };
    const dx = x - hold.anchor.x;
    const dy = y - hold.anchor.y;

    if (Math.hypot(dx, dy) > hold.sizes.deadZone) {
      this.used = true;
      hold.dragged = true;
      hold.steady = steadyDirections(Math.atan2(dy, dx), hold.steady);
    } else {
      hold.steady = NO_DIRECTION;
    }
  }

  /** The finger lifted: the drag it ended with is reported on the next frame. */
  lift() {
    this.lifted = this.hold;
    this.hold = null;
  }

  /** Let go without reporting a release, and forget anything unread. */
  drop() {
    this.hold = null;
    this.lifted = null;
    this.frameLifted = null;
    this.travel = { x: 0, y: 0 };
    this.frameTravel = { x: 0, y: 0 };
  }

  nextFrame() {
    this.frameTravel = this.travel;
    this.travel = { x: 0, y: 0 };
    this.frameLifted = this.lifted;
    this.lifted = null;
  }

  state() {
    const { frameTravel, hold } = this;

    const state: TouchStickState = {
      ...(hold ? read(hold) : IDLE),
      travelX: frameTravel.x,
      travelY: frameTravel.y,
    };

    return state;
  }

  released() {
    const { frameLifted, frameTravel } = this;

    if (!frameLifted) {
      return null;
    }

    const state: TouchStickState = {
      ...read(frameLifted),
      travelX: frameTravel.x,
      travelY: frameTravel.y,
    };

    return state;
  }

  layout(viewport: Viewport) {
    const { hold } = this;
    const sizes = hold?.sizes ?? this.sizes(viewport);
    const at = this.spot(viewport, sizes);

    if (!at) {
      return null;
    }

    const dx = hold ? hold.cur.x - hold.anchor.x : 0;
    const dy = hold ? hold.cur.y - hold.anchor.y : 0;
    const reach = Math.min(1, sizes.radius / Math.max(1, Math.hypot(dx, dy)));

    const layout: StickLayout = {
      ...sizes,
      active: hold !== null,
      id: this.id,
      knobX: at.x + dx * reach,
      knobY: at.y + dy * reach,
      label: this.options.label,
      x: at.x,
      y: at.y,
    };

    return layout;
  }

  private spot(viewport: Viewport, sizes: Sizes) {
    const { hint, position, region } = this.options;

    if (position) {
      return position(viewport);
    }

    if (this.hold) {
      return this.hold.anchor;
    }

    if (this.used || hint === false) {
      return null;
    }

    if (hint) {
      return hint(viewport);
    }

    const corner = this.cornerHinted ? cornerHint(viewport, sizes.baseRadius) : null;

    return corner && (region?.(corner, viewport) ?? true) ? corner : null;
  }

  private sizes(viewport: Viewport) {
    const { baseRadius, deadZone = 8, knobRadius = 26, radius = 64, scale } = this.options;
    const by = scale?.(viewport) ?? 1;

    const sizes: Sizes = {
      baseRadius: (baseRadius ?? radius) * by,
      deadZone: deadZone * by,
      knobRadius: knobRadius * by,
      radius: radius * by,
    };

    return sizes;
  }
}
