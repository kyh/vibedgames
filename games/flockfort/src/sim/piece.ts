import { PIECES, RAISE_COST, TIER_HP } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";

export interface Piece {
  id: number;
  kind: PieceKind;
  x: number;
  y: number;
  hp: number;
  owner: string;
  slingAt: number;
  /** Layers of wall, one to three. */
  tier: number;
  /** What sits on the wall. */
  top: PieceKind | "";
  crackedUntil: number;
  hurtAt: number;
  /** When each layer and topper was done, counted across the map, latest last. */
  stamps: number[];
}

/** What a piece does: its topper's work, else its own. */
export const workOf = (p: Piece) => p.top || p.kind;

export const isWall = (kind: PieceKind) => PIECES[kind].role === "wall";

/** Pieces a sheep walks into and a wolf can't: hay, burrows and the keep. */
export const shelters = (kind: PieceKind) =>
  kind === "hollow" || kind === "burrow" || kind === "keep";

export const isRaised = (p: Piece) => p.top !== "";

/** How much a piece can take, whole: its layers and what sits on them. */
export const fullHp = (p: Pick<Piece, "kind" | "tier" | "top">) =>
  PIECES[p.kind].hp * (TIER_HP[p.tier - 1]?.[0] ?? 1) +
  (TIER_HP[p.tier - 1]?.[1] ?? 0) +
  (p.top ? PIECES[p.top].hp : 0);

/** Every acorn that went into a piece. */
export const worthOf = (p: Piece) =>
  PIECES[p.kind].cost +
  RAISE_COST.slice(0, p.tier).reduce<number>((sum, cost) => sum + cost, 0) +
  (p.top ? PIECES[p.top].cost : 0);
