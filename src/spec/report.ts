/** The machine-readable answer, shared by the command line and the web export. */
import { pathLabels, pathText } from "./describe.js";
import type { ContractInterface } from "./model.js";
import type { Reach } from "./reach.js";

export type Source =
  | { kind: "testnet"; contractId: string; wasmHash: string; ledger: number; readAt: string }
  | { kind: "local file"; wasmHash: string };

export function reachReport(source: Source, spec: ContractInterface, answer: Reach) {
  const reaching = [...new Set(answer.paths.map((path) => path.function))];
  return {
    tool: "type-tray",
    source,
    type: answer.type,
    verdict: answer.verdict,
    complete: answer.verdict === "complete",
    functionsDeclared: spec.functions.length,
    functionsReaching: reaching,
    paths: answer.paths.map((path) => ({
      function: path.function,
      direction: path.direction,
      text: pathText(path),
      labels: pathLabels(path),
      recursive: path.recursive,
    })),
    problems: answer.problems,
    notes: answer.notes,
  };
}
