/**
 * The local test: edit one reference in a copy of the teaching interface and
 * see the lookup change. Nothing here is Testnet evidence.
 */
import type { ContractInterface, TypeRef } from "./model.js";

export interface Experiment {
  id: string;
  label: string;
  apply(spec: ContractInterface): ContractInterface;
}

function editCopy(
  spec: ContractInterface,
  edit: (copy: ContractInterface) => void,
): ContractInterface {
  const copy = structuredClone(spec);
  edit(copy);
  return copy;
}

function setJobLane(copy: ContractInterface, type: TypeRef | null): void {
  const job = copy.definitions.get("Job")?.[0];
  const index = job?.members.findIndex((member) => member.step === "lane") ?? -1;
  if (!job || index < 0) throw new Error("This interface has no Job.lane to edit.");
  if (type) job.members[index] = { step: "lane", type };
  else job.members.splice(index, 1);
}

export const EXPERIMENTS: Experiment[] = [
  {
    id: "remove",
    label: "Remove Job.lane",
    apply: (spec) => editCopy(spec, (copy) => setJobLane(copy, null)),
  },
  {
    id: "redirect",
    label: "Point Job.lane at Report",
    apply: (spec) => editCopy(spec, (copy) => setJobLane(copy, { kind: "named", name: "Report" })),
  },
  {
    id: "missing",
    label: "Point Job.lane at a type nobody defines",
    apply: (spec) => editCopy(spec, (copy) => setJobLane(copy, { kind: "named", name: "Gone" })),
  },
];
