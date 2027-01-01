import { roundHalfToEven } from "../pymath.ts";
import { lookup } from "./json.ts";

/**
 * Prompt builders for the two generation steps: a single directional *anchor*
 * sprite, and a *pose board* whose grid cells become animation frames.
 *
 * The wording here is craft, not decoration. The alternating-pixel guide role,
 * the implied-grid layout, the per-cell safe area, the facing lock and the full
 * chroma/no-shadow litany are what keep a generated board sliceable — a model
 * given looser wording returns a contact sheet with borders, drifting scale, or
 * a mirrored frame, none of which the deterministic pipeline can repair. Do not
 * paraphrase these strings.
 */

export interface Direction {
  id: string;
  label: string;
  promptName: string;
  screenFacing: string;
}

const DIRECTIONS = {
  e: {
    id: "e",
    label: "East",
    promptName: "east / right-facing",
    screenFacing: "profile facing screen-right",
  },
  n: {
    id: "n",
    label: "North",
    promptName: "north / back-facing",
    screenFacing: "back-facing, away from the viewer",
  },
  ne: {
    id: "ne",
    label: "North-East",
    promptName: "north-east / back-right-facing",
    screenFacing: "diagonal back-right-facing, away from the viewer",
  },
  nw: {
    id: "nw",
    label: "North-West",
    promptName: "north-west / back-left-facing",
    screenFacing: "diagonal back-left-facing, away toward screen-left",
  },
  s: {
    id: "s",
    label: "South",
    promptName: "south / front-facing",
    screenFacing: "front-facing, toward the viewer",
  },
  se: {
    id: "se",
    label: "South-East",
    promptName: "south-east / front-right-facing",
    screenFacing: "diagonal front-right-facing, toward screen-right",
  },
  sw: {
    id: "sw",
    label: "South-West",
    promptName: "south-west / front-left-facing",
    screenFacing: "diagonal front-left-facing, toward screen-left",
  },
  w: {
    id: "w",
    label: "West",
    promptName: "west / left-facing",
    screenFacing: "profile facing screen-left",
  },
};

export const getDirection = (directionId: string) => {
  const resolved = (directionId || "").trim().toLowerCase();
  const direction = lookup(DIRECTIONS, resolved);

  if (!direction) {
    throw new Error(
      `unknown direction '${directionId}'; expected one of: ${Object.keys(DIRECTIONS).join(", ")}`,
    );
  }

  return direction;
};

const ANCHOR_GAME_VIEWS = {
  adventure: "point-and-click adventure character view",
  generic: "generic 2D game asset pipeline",
  isometric: "experimental true isometric tactics / diamond-tile game",
  platformer: "side-scrolling / side-view platformer or action game",
  "point-and-click": "point-and-click adventure character view",
  "rts-oblique": "Warcraft-like elevated oblique RTS unit camera",
  "top-down": "experimental loose top-down or three-quarter top-down game",
};

const ANCHOR_ROLES = {
  character: "playable or NPC character",
  enemy: "enemy or creature",
  object: "non-character game object",
  prop: "small interactive or decorative prop",
  turret: "planted turret or mechanical hazard",
};

const VIEW_ALIASES = {
  "adventure-game": "adventure",
  "iso-rts": "rts-oblique",
  "isometric-rts": "rts-oblique",
  isometric_rts: "rts-oblique",
  "oblique-rts": "rts-oblique",
  pnc: "adventure",
  "point-and-click": "adventure",
  point_and_click: "adventure",
  rts: "rts-oblique",
  "rts-oblique": "rts-oblique",
  rts_oblique: "rts-oblique",
  "side-scroller": "platformer",
  warcraft: "rts-oblique",
  "warcraft-rts": "rts-oblique",
};

const resolveAnchorGameView = (gameView: string | null) => {
  let resolved = (gameView === null || gameView === "" ? "platformer" : gameView)
    .trim()
    .toLowerCase();

  resolved = lookup(VIEW_ALIASES, resolved) ?? resolved;

  if (!(resolved in ANCHOR_GAME_VIEWS)) {
    const known = Object.keys(ANCHOR_GAME_VIEWS).toSorted().join(", ");
    throw new Error(`unknown anchor game view '${gameView}'; expected one of: ${known}`);
  }

  return resolved;
};

const resolveAnchorRole = (anchorRole: string | null) => {
  const resolved = (anchorRole === null || anchorRole === "" ? "character" : anchorRole)
    .trim()
    .toLowerCase();

  if (!(resolved in ANCHOR_ROLES)) {
    const known = Object.keys(ANCHOR_ROLES).toSorted().join(", ");
    throw new Error(`unknown anchor role '${anchorRole}'; expected one of: ${known}`);
  }

  return resolved;
};

const styleBlock = (style: string | null) => {
  if (style === null || style === undefined) {
    return "";
  }

  if (style === "lobit-v1") {
    return `
Style constraints (low-bit pixel-sprite production art):
- Deliberately simple low-bit pixel-sprite production art.
- Limited 8 to 12 color feeling.
- Big readable pixel clusters and clean stepped edges.
- Compact silhouettes that remain readable inside 256x256 runtime cells.
- Broad identity preservation only, with tiny details collapsed into a few big visual cues.
- No ornate trim, jewelry, stitching, buttons, buckles, texture noise, fabric weave, cloth-fold detail, or layered micro-props.
- Native snapped height should feel roughly 100-130px; do not produce overly tall or dense detail.
`;
  }

  if (style === "high-fidelity-v1") {
    return `
Style constraints (high-fidelity / mixel pixel-art):
- High-fidelity 2D pixel-art-inspired game sprite.
- Richer color ramps and texture are acceptable.
- Mixed pixels are acceptable at the target game resolution.
- Preserve more of the source identity and style than a low-bit treatment.
- Still keep one centered full-body/object subject on an exact flat chroma matte.
- No scenery, shadows, checkerboards, faux transparency, or cropped limbs.
`;
  }

  if (style === "preserve-reference-v1") {
    return `
Style constraints (source-faithful preservation):
- The source/reference image is strict visual authority, not just broad identity input.
- Do not redesign, mature, de-chibi, normalize, westernize, or reinterpret.
- Only adapt canvas, background, and facing as required.
- Pixel snapping and palette cleanup may happen later, but they must not imply an aesthetic redesign.
- Preserve chibi proportions, head/body ratio, silhouette, outfit, palette, line weight, rendering style, facial design, and shape language.
- Still keep one centered character/object on an exact flat chroma matte.
`;
  }

  throw new Error(
    `unknown style '${style}'; expected one of: lobit-v1, high-fidelity-v1, preserve-reference-v1`,
  );
};

/**
 * Appends a style preset's block. The blocks spell out the visual constraints
 * so the project's own preset name is never sent to a model.
 */
export const withStyle = (prompt: string, style: string | null) => {
  const block = styleBlock(style);

  return block ? `${prompt}${block}` : prompt;
};

const chromaPhrase = (chroma: string) => {
  const names = {
    "#0000FF": "chroma blue #0000FF",
    "#00FF00": "chroma green #00FF00",
    "#FF00FF": "chroma magenta #FF00FF",
  };

  return lookup(names, chroma.toUpperCase()) ?? `chroma color ${chroma}`;
};

const chromaName = (chroma: string) => {
  const names = {
    "#0000FF": "chroma blue",
    "#00FF00": "chroma green",
    "#FF00FF": "chroma magenta",
  };

  return lookup(names, chroma.toUpperCase()) ?? "chroma color";
};

const directionLine = (direction: Direction, gameView: string) => {
  if (gameView === "adventure") {
    const lines = {
      e: "east / screen-right adventure profile",
      n: "north / back-facing adventure standing view",
      ne: "north-east / back-right three-quarter adventure view",
      nw: "north-west / back-left three-quarter adventure view",
      s: "south / front-facing adventure standing view",
      se: "south-east / front-right three-quarter adventure view",
      sw: "south-west / front-left three-quarter adventure view",
      w: "west / screen-left adventure profile",
    };

    return lookup(lines, direction.id) ?? direction.screenFacing;
  }

  if (gameView === "rts-oblique") {
    const lines = {
      e: "east / screen-right-facing from the fixed elevated RTS camera, not a pure side profile",
      n: "north / back-facing as a compact unit rotated on an oblique RTS ground plane",
      ne: "north-east / back-right-facing as a compact unit rotated on an oblique RTS ground plane",
      nw: "north-west / back-left-facing as a compact unit rotated on an oblique RTS ground plane",
      s: "south / front-facing from the fixed elevated RTS camera, not a straight-on portrait",
      se: "south-east / front-right-facing as a compact unit rotated on an oblique RTS ground plane",
      sw: "south-west / front-left-facing as a compact unit rotated on an oblique RTS ground plane",
      w: "west / screen-left-facing from the fixed elevated RTS camera, not a pure side profile",
    };

    return lookup(lines, direction.id) ?? direction.screenFacing;
  }

  return direction.screenFacing;
};

const anchorCompositionGuidance = (gameView: string) => {
  if (gameView === "adventure") {
    return `- One isolated full-height point-and-click adventure character centered on the canvas.
- Whole body visible from head to feet with a clear grounded standing silhouette.
- The visible character should occupy roughly 65-80% of the 1024 canvas height.
- Use generous empty chroma matte around the character on all sides.
- Feet should feel planted for click-to-walk navigation, but do not draw a floor, ellipse, or shadow.`;
  }

  if (gameView === "rts-oblique") {
    return `- One isolated small RTS unit sprite centered on the canvas.
- Whole unit visible, including head, weapon, hands, body, and feet, but not drawn as a tall full-height character turnaround.
- Compact squat footprint; the visible unit should occupy roughly 35-45% of the 1024 canvas height.
- Generous empty chroma matte around the unit on all sides.
- Feet planted on an implied RTS ground plane, but do not draw the ground plane.`;
  }

  return `- One isolated full-body sprite centered on the canvas.
- Full body visible from head to feet.`;
};

const anchorAvoidGuidance = (gameView: string) => {
  if (gameView === "adventure") {
    return `- not a side-view platformer profile unless direction is explicitly east or west
- not an overhead top-down unit
- not a squat RTS unit
- not a fighting-game combat stance
- not a portrait crop`;
  }

  if (gameView === "rts-oblique") {
    return `- not a tall full-height character turnaround
- not a side-view platformer sprite
- not a fighting-game character sprite
- not a portrait pose
- not a paper-doll front view
- not a large character illustration`;
  }

  return "";
};

const directionViewGuidance = (direction: Direction, gameView: string) => {
  if (gameView === "adventure") {
    if (direction.id === "sw" || direction.id === "se") {
      const side = direction.id === "sw" ? "screen-left" : "screen-right";

      return `- Use a classic point-and-click adventure character camera: orthographic or near-orthographic, slightly above eye level, full-body, grounded, and asset-focused.
- Make this a clean front three-quarter standing view angled toward ${side}.
- Keep enough face, chest, and body front visible for dialogue and object-interaction readability.
- Direction must be ${directionLine(direction, gameView)}.
- Do not make a true side-scrolling profile, overhead unit, RTS unit, fighting-game combat pose, or portrait.`;
    }

    return `- Use a classic point-and-click adventure character camera: orthographic or near-orthographic, slightly above eye level, full-body, grounded, and asset-focused.
- Direction must be ${directionLine(direction, gameView)}.
- Keep the pose neutral and suitable for click-to-walk navigation, dialogue, and object interaction.
- Do not make an overhead unit, squat RTS unit, fighting-game combat pose, or portrait.`;
  }

  if (gameView === "rts-oblique") {
    return `- Use an elevated oblique RTS camera, similar to Warcraft-like unit sprites, not a platformer, fighting-game, or strict tactics-isometric camera.
- The sprite should read as a small RTS unit standing on an implied RTS ground plane.
- Keep the camera above the unit enough that the top planes of the head, shoulders, armor, weapon, and boots are visible.
- Use foreshortened, compact, squat body proportions appropriate for an RTS unit; do not create a tall full-height character.
- Direction must be ${directionLine(direction, gameView)}.
- Keep feet planted on the implied RTS ground plane with clear ground contact.
- Do not make a pure side-view platformer profile, a straight-on front portrait, a paper-doll turnaround, or a large character illustration.`;
  }

  if (gameView === "isometric") {
    return `- Experimental true isometric / tactics-style camera. This path is less tested than platformer and rts-oblique.
- Aim for a diamond-tile tactics view with visible top planes and compact foreshortened proportions.
- Direction must be ${direction.screenFacing} from a consistent isometric tactics camera.
- Do not make a pure side-view platformer profile or a straight-on front portrait.`;
  }

  if (gameView === "platformer") {
    if (direction.id === "w") {
      return `- Make this a true side-view profile for a side-scrolling game, facing screen-left.
- Do not leave it front-facing or three-quarter-facing.
- Only the side of the head, side of the torso, and one side of the body should read clearly.`;
    }

    if (direction.id === "e") {
      return `- Make this a true side-view profile for a side-scrolling game, facing screen-right.
- Do not leave it front-facing or three-quarter-facing.
- Only the side of the head, side of the torso, and one side of the body should read clearly.`;
    }

    if (direction.id === "s") {
      return `- Make this a front-facing orthographic sprite view for a side-scroller turnaround.
- Do not make an overhead or top-down camera view.`;
    }

    if (direction.id === "n") {
      return `- Make this a back-facing orthographic sprite view for a side-scroller turnaround.
- Do not make an overhead or top-down camera view.`;
    }
  }

  if (gameView === "top-down") {
    return `- Experimental top-down or three-quarter top-down camera. This path is less tested than platformer.
- Make the facing readable for a top-down or three-quarter top-down game.
- Preserve the gameplay direction clearly without switching to a side-scroller profile unless the requested direction calls for profile readability.`;
  }

  return `- Make the requested direction readable as a neutral 2D game sprite view.
- Keep the camera orthographic and asset-focused.`;
};

const anchorRoleGuidance = (anchorRole: string) => {
  if (anchorRole === "enemy") {
    return `- Preserve the enemy's core body plan, threat shape, and readable attack silhouette.
- Do not turn it into a different creature type, vehicle, turret, quadruped, or humanoid unless image 1 already establishes that shape.`;
  }

  if (anchorRole === "turret") {
    return `- Preserve the planted base, barrel/muzzle orientation, and mechanical silhouette.
- Do not add legs, a humanoid body, a face, hands, or walking anatomy unless image 1 already has them.`;
  }

  if (anchorRole === "prop" || anchorRole === "object") {
    return `- Preserve the object's simple physical form and readable silhouette.
- Do not anthropomorphize it, add a face, add limbs, or turn it into a character.`;
  }

  return `- Preserve the character's body plan, outfit blocks, readable pose language, and silhouette.
- Do not add or remove major anatomy.`;
};

const anchorContextGuidance = (anchorContext: string | null) => {
  const context = (anchorContext === null || anchorContext === "" ? "" : anchorContext).trim();

  return context
    ? `Additional game context: ${context}`
    : "Additional game context: none supplied.";
};

export const renderAnchorPrompt = (
  direction: Direction,
  options: {
    gameView?: string;
    anchorRole?: string;
    anchorContext?: string | null;
    chroma?: string;
    guideImage?: boolean;
  } = {},
) => {
  const {
    gameView = "platformer",
    anchorRole = "character",
    anchorContext = null,
    guideImage = false,
    chroma = "#00FF00",
  } = options;

  const resolvedView = resolveAnchorGameView(gameView);
  const resolvedRole = resolveAnchorRole(anchorRole);

  return `Intended use: a reusable single-frame directional anchor sprite for a 2D game asset pipeline.

Game view: ${lookup(ANCHOR_GAME_VIEWS, resolvedView)}.
Asset role: ${lookup(ANCHOR_ROLES, resolvedRole)}.
${anchorContextGuidance(anchorContext)}

Image 1 role: identity anchor. Preserve the exact approved asset identity, silhouette, proportions, palette blocks, and pixel-art readability from this reference image.${
    guideImage
      ? "\nImage 2 role: pixel-style guide. Use this only to reinforce the crisp pixelated treatment, chunky pixel texture, square canvas discipline, and sprite readability. Do not copy guide pixels, checker patterns, borders, labels, or layout marks into the output."
      : ""
  }

Primary request: generate a single-frame ${direction.promptName} anchor sprite.

Subject:
- Same game asset as image 1.
- Direction: ${directionLine(direction, resolvedView)}.
- Keep this as the same asset, not a redesign.
${directionViewGuidance(direction, resolvedView)}
${anchorRoleGuidance(resolvedRole)}
- Preserve a weapon, tool, barrel, arm, claw, base, or other functional part only if it is clearly part of image 1.
- Do not invent new equipment, limbs, weapons, wheels, legs, scenery, or effects.

Look and rendering:
- Pixelated game-sprite art with crisp chunky edges.
- Preserve the visual family of image 1.
- No painterly shading, no blur, no soft gradients.

Background and composition:
- 1024x1024 square canvas.
${anchorCompositionGuidance(resolvedView)}
- Use an opaque exact flat ${chromaName(chroma)} background: ${chroma}.
- No gradients, texture, anti-aliased haze, lighting effects, checkerboards, faux transparency, or background shadows.
- No cast shadow, ground shadow, contact shadow, glow, particles, or effects touching the background.
- No scenery, UI, labels, text, props, borders, shadows, or extra characters.
- Do not create an animation sheet; deliver one anchor pose only.

Avoid:
- realism
- redesigns
- costume changes
- body-plan changes
- tiny framing
- cropped feet or cropped hair
- floor shadows or environment backdrops
- non-green backgrounds
${anchorAvoidGuidance(resolvedView)}
`;
};

export interface PoseBoardPreset {
  id: string;
  width: number;
  height: number;
  columns: number;
  rows: number;
}

const POSE_BOARD_PRESETS = {
  eight: { columns: 4, height: 1024, id: "eight", rows: 2, width: 2048 },
  hires: { columns: 4, height: 1536, id: "hires", rows: 3, width: 2048 },
  six: { columns: 3, height: 1024, id: "six", rows: 2, width: 1536 },
  standard: { columns: 4, height: 1152, id: "standard", rows: 3, width: 1536 },
};

const cellWidth = (p: PoseBoardPreset) => Math.floor(p.width / p.columns);
const cellHeight = (p: PoseBoardPreset) => Math.floor(p.height / p.rows);
export const totalCells = (p: PoseBoardPreset) => p.columns * p.rows;

export const resolvePoseBoardPreset = (presetId: string | null) => {
  const resolved = presetId === null || presetId === "" ? "standard" : presetId;
  const preset = lookup(POSE_BOARD_PRESETS, resolved);

  if (!preset) {
    const known = Object.keys(POSE_BOARD_PRESETS).toSorted().join(", ");
    throw new Error(`unknown pose board preset '${resolved}'; expected one of: ${known}`);
  }

  if (preset.width % preset.columns || preset.height % preset.rows) {
    throw new Error(`pose board preset '${preset.id}' does not divide evenly into its grid`);
  }

  return preset;
};

const labelForIndex = (labels: string[], index: number, frameCount: number) => {
  let position: number;

  if (frameCount <= 1) {
    position = 0;
  } else if (frameCount === labels.length) {
    position = index - 1;
  } else {
    position = roundHalfToEven(((index - 1) * (labels.length - 1)) / (frameCount - 1));
  }

  const label = labels[position];

  if (label === undefined) {
    throw new Error(`frame ${index} of ${frameCount} has no label`);
  }

  return label;
};

type Leg = "NEAR" | "FAR";

interface Phase {
  front: Leg;
  pose: string;
}

const WALK_HALF: Phase[] = [
  {
    front: "NEAR",
    pose: "contact: a long, wide stride; NEAR leg reaches forward, heel touching down; FAR leg trails behind on its toe; FAR arm forward, NEAR arm back",
  },
  {
    front: "NEAR",
    pose: "down: weight sinks onto the bent NEAR leg, body at its lowest; FAR foot peels off the ground behind; FAR arm forward",
  },
  {
    front: "FAR",
    pose: "passing: NEAR leg straight under the body carrying the weight; FAR leg swings past it, knee bent, foot off the ground; arms close to the body",
  },
  {
    front: "FAR",
    pose: "up: body at its highest, rising on the toe of the NEAR leg, which is now behind; FAR leg reaches forward to step, foot off the ground; NEAR arm forward",
  },
];

const RUN_HALF: Phase[] = [
  {
    front: "NEAR",
    pose: "contact: NEAR foot lands under the leaning body; FAR leg folded behind, heel up; FAR arm forward, NEAR arm back",
  },
  {
    front: "NEAR",
    pose: "down: NEAR knee bends deep under the weight, body at its lowest; FAR knee swings through; FAR arm forward",
  },
  {
    front: "FAR",
    pose: "push-off: NEAR leg drives straight back against the ground; FAR knee lifted high in front; NEAR arm forward, FAR arm back",
  },
  {
    front: "FAR",
    pose: "airborne: both feet off the ground, legs split wide, FAR leg reaching forward, NEAR leg trailing; NEAR arm forward, FAR arm back",
  },
];

const swapLimbs = (text: string) =>
  text.replaceAll(/NEAR|FAR/gu, (limb) => (limb === "NEAR" ? "FAR" : "NEAR"));

const bothHalves = (half: Phase[]) => [
  ...half,
  ...half.map(
    ({ front, pose }) =>
      ({
        front: front === "NEAR" ? "FAR" : "NEAR",
        pose: swapLimbs(pose),
      }) satisfies Phase,
  ),
];

const WALK_CYCLE = bothHalves(WALK_HALF);
const RUN_CYCLE = bothHalves(RUN_HALF);

const CYCLES = {
  run: RUN_CYCLE,
  walk: WALK_CYCLE,
  walk_backward: WALK_CYCLE.toReversed(),
  walk_forward: WALK_CYCLE,
} satisfies Record<string, Phase[]>;

/** Whether the action is a walk or run, which has a foot on the ground in every row of a board. */
export const isLegCycle = (actionId: string) => lookup<Phase[]>(CYCLES, actionId) !== undefined;

const HALF_CYCLE_PICKS = {
  run: [[3], [0, 3], [0, 2, 3]],
  walk: [[0], [0, 2], [0, 1, 2]],
};

const cyclePhases = (actionId: string, frameCount: number) => {
  const cycle = lookup<Phase[]>(CYCLES, actionId);

  if (!cycle) {
    return null;
  }

  const half = frameCount / 2;
  const picks = HALF_CYCLE_PICKS[actionId === "run" ? "run" : "walk"][half - 1];

  return Array.from({ length: frameCount }, (_, i) => {
    const pick = picks?.[i % half];

    const position =
      pick === undefined
        ? (i * cycle.length) / frameCount
        : pick + (i >= half ? cycle.length / 2 : 0);

    const at = Math.floor(position);
    const between = frameCount > cycle.length && position !== at;

    return { next: between ? cycle[(at + 1) % cycle.length] : undefined, phase: cycle[at] };
  });
};

const phaseName = ({ front, pose }: Phase) =>
  `${pose.slice(0, pose.indexOf(":"))} (${front} leg in front)`;

const cycleLabel = (actionId: string, index: number, frameCount: number) => {
  const frame = cyclePhases(actionId, frameCount)?.[index - 1];

  if (!frame?.phase) {
    return null;
  }

  return frame.next
    ? `halfway from ${phaseName(frame.phase)} to ${phaseName(frame.next)}`
    : frame.phase.pose;
};

const isSideOn = (direction: Direction) => direction.id !== "n" && direction.id !== "s";

/**
 * Whether `--paint-legs` applies. Without paint a model draws the same leg in
 * front in both halves of a side-on cycle, however the legs are named.
 */
export const canPaintLegs = (actionId: string, direction: Direction) =>
  isLegCycle(actionId) && isSideOn(direction);

const LEG_PAINT = { FAR: "BLUE", NEAR: "RED" };

const nameLimbs = (text: string, direction: Direction, paintLegs: boolean) => {
  if (!isSideOn(direction)) {
    return text.replaceAll("NEAR", "LEFT").replaceAll("FAR", "RIGHT");
  }

  return paintLegs
    ? text
        .replaceAll(/NEAR (?!arm)/gu, `${LEG_PAINT.NEAR} `)
        .replaceAll(/FAR (?!arm)/gu, `${LEG_PAINT.FAR} `)
    : text;
};

const limbBlock = (
  actionId: string,
  direction: Direction,
  frameCount: number,
  paintLegs: boolean,
) => {
  const phases = cyclePhases(actionId, frameCount);

  if (!phases) {
    return "";
  }

  const half = frameCount / 2;

  const swap = Number.isInteger(half)
    ? `\n- Frames ${half + 1}-${frameCount} mirror the leg roles of frames 1-${half}: the other leg leads. They must not repeat frames 1-${half}.`
    : "";

  const air = phases.some(({ phase }) => phase?.pose.startsWith("airborne") === true)
    ? "\n- In the airborne frames both feet clear the shared ground line; do not pull the body down to it."
    : "";

  if (paintLegs) {
    return `
Leg paint (temporary guide colors, restored to the costume later):
- The near leg, on the viewer's side, is flat solid RED #FF2A2A from hip to ankle, the far leg flat solid BLUE #2A5BFF. Paint stops at the ankle: both shoes keep image 1's color, no red or blue.
- The paint belongs to the leg, not to its position: the RED leg stays red in every cell, forward or back, and is always drawn in front of the BLUE leg where they cross.
- Exactly one RED leg and one BLUE leg in every cell, and two arms that swing opposite to the legs. The NEAR arm is on the viewer's side, the FAR arm partly behind the body.${swap}${air}
`;
  }

  const naming = isSideOn(direction)
    ? "NEAR limbs are on the viewer's side: drawn in front of the body, at normal brightness. FAR limbs are on the other side: partly hidden behind the body, one clear shade darker."
    : "LEFT and RIGHT are the character's own left and right.";

  return `
Limbs:
- ${naming}
- Exactly two legs and two arms in every cell, clearly separated and readable. Arms swing opposite to the legs.${swap}${air}
`;
};

const LABELS = {
  attack: [
    "ready stance, weapon held back",
    "anticipation, weapon drawing back and up",
    "wind-up peak, weapon at the top of the back-swing",
    "swing begins, weapon starting forward along the strike arc",
    "mid-strike, weapon sweeping across the body centerline",
    "contact, weapon at the far forward end of the arc",
    "follow-through, weapon overshooting past contact",
    "recovery, weapon returning toward the ready guard",
    "settle toward ready",
    "return to ready stance",
  ],
  block_high: [
    "ready stance",
    "arms or shield start rising",
    "guard raised in front of the head, knees softening",
    "braced high guard, weight back",
    "braced high guard, absorbing a hit",
    "held high guard",
  ],
  block_low: [
    "ready stance",
    "knees bend, arms or shield start dropping",
    "low crouch, guard in front of the shins",
    "braced low guard, weight back",
    "braced low guard, absorbing a hit",
    "held low guard",
  ],
  crouch: [
    "upright ready stance",
    "crouch anticipation",
    "lowering into crouch",
    "lowest crouched hold",
    "rising from crouch",
    "return to ready stance",
  ],
  dash: [
    "ready stance",
    "coiled low, weight on the back leg",
    "launch, back leg driving, body stretched forward",
    "full dash, body low and level, legs split",
    "braking, front foot planted ahead, body leaning back",
    "settle into ready stance",
  ],
  death: [
    "idle start",
    "hit reaction",
    "stagger",
    "collapse start",
    "falling",
    "impact",
    "settle",
    "still pose",
    "final still",
    "final hold",
  ],
  examine: [
    "idle start",
    "attention shift",
    "lean begins",
    "peer forward",
    "examine peak",
    "thoughtful hold",
    "lean eases back",
    "head returns",
    "settle",
    "return to idle",
  ],
  get_up: [
    "lying flat on the ground",
    "head and shoulders lift",
    "propped on one arm",
    "one knee drawn under the body",
    "kneeling on one knee, torso upright",
    "pushing up off the front foot",
    "nearly standing, knees bent",
    "ready stance",
  ],
  give: [
    "idle start",
    "prepare item hand",
    "arm extends",
    "offering pose",
    "offer hold",
    "release or accept beat",
    "arm retracts",
    "hand returns",
    "settle",
    "return to idle",
  ],
  hurt: [
    "idle start",
    "impact anticipation",
    "impact recoil",
    "hit peak",
    "recover balance",
    "return to guard",
  ],
  idle: [
    "settled idle",
    "tiny breathing rise",
    "breathing rise",
    "breathing peak",
    "soft blink or cloth sway",
    "small breathing fall",
    "settling fall",
    "near neutral",
    "return to settled idle",
    "loop hold matching frame 1",
  ],
  interact: [
    "idle start",
    "anticipate reach",
    "arm extends",
    "operate or take peak",
    "brief contact hold",
    "release",
    "arm returns",
    "settle",
    "return to idle",
    "idle hold",
  ],
  jump: [
    "ready stance",
    "crouch anticipation",
    "takeoff",
    "airborne peak",
    "falling",
    "landing recovery",
  ],
  pick_up: [
    "idle start",
    "look toward target",
    "bend begins",
    "reach downward",
    "lowest reach",
    "grasp implied object",
    "lift begins",
    "rise with hand close",
    "settle upright",
    "return to idle",
    "idle hold",
    "loop-safe idle",
  ],
  roll: [
    "ready stance",
    "dive forward, hands reaching for the ground",
    "tucked, shoulder on the ground, feet leaving it",
    "tight ball upside down, back on the ground",
    "tight ball, feet coming over",
    "feet on the ground, deep crouch",
    "rising out of the crouch",
    "ready stance",
  ],
  shrug: [
    "idle start",
    "confused anticipation",
    "shoulders lift",
    "palms open",
    "shrug peak",
    "head tilt hold",
    "shoulders relax",
    "hands lower",
    "settle",
    "return to idle",
  ],
  talk: [
    "settled speaking idle",
    "small head turn",
    "hand gesture begins",
    "gesture opens",
    "gesture peak",
    "soft emphasis",
    "gesture relaxes",
    "hand returns",
    "near speaking idle",
    "loop hold matching frame 1",
  ],
  use: [
    "idle start",
    "anticipate reach",
    "reach outward",
    "hand meets implied control",
    "operate peak",
    "brief hold",
    "release",
    "arm returns",
    "settle",
    "return to idle",
  ],
} satisfies Record<string, string[]>;

const frameLabel = (action: string, index: number, frameCount: number) => {
  if (action === "knockdown") {
    return labelForIndex(LABELS.death, index, frameCount);
  }

  if (action === "light_attack" || action === "heavy_attack") {
    return labelForIndex(LABELS.attack, index, frameCount);
  }

  const phase = cycleLabel(action, index, frameCount);

  if (phase !== null) {
    return phase;
  }

  const labels = lookup(LABELS, action);

  if (labels) {
    return labelForIndex(labels, index, frameCount);
  }

  return `${action} pose ${index}`;
};

const ADVENTURE_ACTIONS = new Set([
  "talk",
  "interact",
  "pick_up",
  "use",
  "examine",
  "give",
  "shrug",
]);

const renderFrameGuidance = (
  action: string,
  direction: Direction,
  frameCount: number,
  framePromptStyle: string,
  paintLegs: boolean,
) => {
  if (framePromptStyle !== "specific" && framePromptStyle !== "loose") {
    throw new Error("frame_prompt_style must be specific or loose");
  }

  if (framePromptStyle === "specific") {
    return Array.from(
      { length: frameCount },
      (_, i) =>
        `- Frame ${i + 1}: ${nameLimbs(frameLabel(action, i + 1, frameCount), direction, paintLegs)}`,
    ).join("\n");
  }

  if (action === "attack") {
    return `Motion guidance:
- Create ${frameCount} readable attack poses that feel like one coherent short game animation.
- Use a clear beginning, anticipation, active strike, follow-through, and recovery back toward the starting stance.
- Let the model choose the exact in-between poses; do not force a named pose into every frame.
- Keep the same attacking side, weapon hand, weapon silhouette, and facing direction across all frames.
- The first frame should read as ready/idle and the final frame should return toward that same ready stance for looping.`;
  }

  if (ADVENTURE_ACTIONS.has(action)) {
    return `Motion guidance:
- Create ${frameCount} readable point-and-click adventure ${action} poses that feel like one coherent character animation.
- Use clear beginning, anticipation, main gesture, follow-through, and recovery or loop poses as appropriate for the action.
- Keep the performance grounded and conversational, not combat-focused.
- Let the model choose exact in-betweens while preserving identity, scale, facing direction, and foot baseline.`;
  }

  return `Motion guidance:
- Create ${frameCount} readable ${action} poses that feel like one coherent short game animation.
- Use clear beginning, middle, and end poses with smooth in-betweens.
- Let the model choose the exact in-between poses; do not force a named pose into every frame.
- Keep identity, scale, facing direction, and foot baseline consistent across all frames.`;
};

const LOOPING_ACTIONS = new Set(["idle", "run", "walk", "walk_forward", "walk_backward", "talk"]);

const motionContinuityBlock = (actionId: string, frameCount: number) => {
  const ending = LOOPING_ACTIONS.has(actionId)
    ? `Frame ${frameCount} returns toward frame 1 so the cycle loops seamlessly.`
    : `Frame 1 is the start of the motion and frame ${frameCount} is its end.`;

  return (
    `\nCritical — read in order, the used cells are ONE continuous ${actionId} motion sampled as ` +
    `${frameCount} consecutive film frames, not ${frameCount} separate poses. Each cell is the next ` +
    `instant: the same limbs, body, held items, and cloth travel further along the SAME single path. ` +
    `${ending}\n`
  );
};

const poseBoardFacingLock = (direction: Direction) => {
  const profile =
    direction.id === "e" || direction.id === "w"
      ? " Never a front view or a back view in any cell."
      : "";

  return (
    `Facing lock: every single cell must keep the SAME facing — ${direction.screenFacing}. ` +
    `Never mirror, flip, rotate, or reverse the body in any frame, including the first and last. ` +
    `A wind-up, recoil, reach, or step that moves backward keeps this same facing.${profile}`
  );
};

const unusedCells = (board: PoseBoardPreset, frameCount: number, chroma: string) =>
  frameCount < totalCells(board)
    ? `\n- Cells after frame ${frameCount} stay entirely flat ${chroma}: no character, marks or texture.`
    : "";

export const renderPoseBoardPrompt = (
  actionId: string,
  direction: Direction,
  frameCount: number,
  options: {
    poseBoard?: PoseBoardPreset | null;
    framePromptStyle?: string;
    chroma?: string;
    guideImage?: boolean;
    /** Paint each leg its own flat colour, so they swap; undo it with `sliceSpritesheet`'s `legColor`. */
    paintLegs?: boolean;
  } = {},
) => {
  const {
    paintLegs = false,
    poseBoard = null,
    framePromptStyle = "specific",
    chroma = "#00FF00",
    guideImage = false,
  } = options;

  const board = poseBoard ?? resolvePoseBoardPreset("standard");
  const phrase = chromaPhrase(chroma);

  const frameLines = renderFrameGuidance(
    actionId,
    direction,
    frameCount,
    framePromptStyle,
    paintLegs,
  );

  return `Intended use: a reusable ${actionId} animation spritesheet for a 2D game.

Image 1 role: identity anchor. Keep this exact approved character: same face, hair, costume, colors, proportions, outline weight and pixel size. Not a redesign.${
    guideImage
      ? `\nImage 2 role: black-and-white alternating-pixel pose-board geometry guide at the exact target size. Use it only for the output aspect ratio, pixel texture and implied ${board.columns} column x ${board.rows} row layout. Do not copy its pixels, checker pattern, grid lines, borders or labels into the output.`
      : ""
  }

${poseBoardFacingLock(direction)}

Primary request: create a ${frameCount}-frame ${actionId} sequence on a ${board.width}x${board.height} pose board. Place the frames in the first ${frameCount} cells of an implied ${board.columns} column x ${board.rows} row grid, reading left to right, top to bottom.
${frameLines}
${limbBlock(actionId, direction, frameCount, paintLegs)}${motionContinuityBlock(actionId, frameCount)}
Look and rendering:
- High-resolution pixelated sprite art with crisp chunky edges and visible pixel structure, all on one consistent pixel grid.
- No painterly rendering, no airbrushing, no soft gradients, no motion blur.

Composition and background:
- Separate character sprites on one uninterrupted flat background. Not a contact sheet, storyboard or framed panel layout.
- Exact canvas ${board.width}x${board.height}; implied grid ${board.columns} columns x ${board.rows} rows; each implied cell ${cellWidth(board)}x${cellHeight(board)} pixels.
- Exactly one full-body figure per used cell, centered, entirely inside its own cell, with clear empty margin on every side. Figures never touch, overlap, or crop against the canvas edge.${unusedCells(board, frameCount, chroma)}
- Scale lock: the EXACT same character size in every cell, one fixed camera, no zoom. Standing height, counted in heads, matches image 1: full-length torso and legs, never squashed to fit.
- Same ground line across every cell of a row: standing feet rest on it, so the character does not float, sink, or drift between frames.
- Every non-character pixel is exact opaque flat ${phrase}, gutters and outer edges included: no gradient, texture, haze, checkerboard or faux transparency.
- No cast, ground or contact shadow, no glow, particles, dust or speed lines, no matte-color spill on the character.
- No scenery, props, text, labels, frame numbers, guide marks, grid lines, cell outlines, borders or extra characters.
`;
};

const flatBackground = (chroma: string) =>
  `Background stays exact opaque flat ${chromaPhrase(chroma)} everywhere: no shadow, glow, text, grid lines or extra figures.`;

const finishedBoard = (actionId: string, frameCount: number, board: PoseBoardPreset) =>
  `Image 1 is a finished ${board.width}x${board.height} pose board: ${frameCount} sprites of one character, ${actionId} action, in an implied ${board.columns} column x ${board.rows} row grid of ${cellWidth(board)}x${cellHeight(board)} cells, frames numbered left to right, top to bottom.`;

/** The edit that redraws one bad frame and leaves the rest of the board alone. */
export const renderRepairPrompt = (
  actionId: string,
  direction: Direction,
  frameCount: number,
  repair: { frame: number; wrong: string },
  options: { poseBoard?: PoseBoardPreset | null; chroma?: string; paintLegs?: boolean } = {},
) => {
  const { chroma = "#00FF00", paintLegs = false, poseBoard = null } = options;
  const board = poseBoard ?? resolvePoseBoardPreset("standard");
  const { frame, wrong } = repair;
  const loops = LOOPING_ACTIONS.has(actionId);
  const before = frame > 1 ? frame - 1 : frameCount;
  const after = frame < frameCount ? frame + 1 : 1;

  const neighbours = [
    ...(frame > 1 || loops ? [`continues the motion out of frame ${before}`] : []),
    ...(frame < frameCount || loops ? [`leads into frame ${after}`] : []),
  ].join(" and ");

  const row = Math.ceil(frame / board.columns);
  const column = frame - (row - 1) * board.columns;
  const label = nameLimbs(frameLabel(actionId, frame, frameCount), direction, paintLegs);

  return `${finishedBoard(actionId, frameCount, board)} Image 2 is the same character's approved sprite, for identity only.

Reproduce image 1 exactly: same canvas, same grid, same character size, same position, same pose, same colors and same pixel grid in every cell. THE ONLY CHANGE is frame ${frame} (row ${row}, column ${column}), which is drawn wrong.

What is wrong in frame ${frame}: ${wrong}
Redraw frame ${frame} as: ${label}${neighbours === "" ? "" : `\nIt ${neighbours}.`}

Frame ${frame} keeps the same head size, body proportions, facing (${direction.screenFacing}), outline weight${paintLegs ? ", leg paint" : ""} and ground line as its neighbours.
${flatBackground(chroma)}
`;
};
