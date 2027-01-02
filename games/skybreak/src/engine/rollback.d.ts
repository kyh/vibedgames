import type { Controls, Rollback } from "../rift/session.ts";

export const INPUT_BYTES: number;
export const quantize: (input: Controls | null) => Controls;
export const sameInput: (a: Controls, b: Controls) => boolean;
export const writeInput: (input: Controls, buffer: DataView, offset: number) => void;
export const readInput: (buffer: DataView, offset: number) => Controls;

type Step<State> = (state: State, inputs: Controls[]) => void;

export const withActionEvents: <State>(step: Step<State>) => Step<State>;

export const createRollback: (
  match: { fighters: string[]; stage: number },
  side: 0 | 1,
) => Omit<Rollback, "state" | "stats"> & {
  stats: () => ReturnType<Rollback["stats"]> & { rollbacks: number; bad: number };
  state: () => ReturnType<Rollback["state"]> & { stocks: number[]; lead: number; map: number };
};
