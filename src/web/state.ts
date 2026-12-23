import type { CreationCheck } from "../chain/creation.js";
import { isFresh, type LiveRead } from "../chain/read.js";
import type { ContractInterface } from "../spec/model.js";
import { EXPERIMENTS } from "../spec/experiment.js";

export type ReadState =
  | { status: "reading"; contractId: string }
  | { status: "failed"; contractId: string; message: string }
  | { status: "read"; contractId: string; read: LiveRead };

export interface State {
  current: ReadState;
  selected: string | null;
  experiment: string | null;
  filter: string;
  creation: CreationCheck | null;
}

/** The interface to draw, and whether it may be presented as live. */
export interface Shown {
  spec: ContractInterface;
  freshness: "live" | "stale" | "local test";
}

export function shownInterface(state: State): Shown | null {
  if (state.current.status !== "read") return null;
  const { read } = state.current;
  const experiment = EXPERIMENTS.find((item) => item.id === state.experiment);
  if (experiment) return { spec: experiment.apply(read.spec), freshness: "local test" };
  return { spec: read.spec, freshness: isFresh(read) ? "live" : "stale" };
}
