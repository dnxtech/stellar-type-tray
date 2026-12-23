/**
 * The reverse lookup: every function input and result whose declared type
 * reaches a chosen named type.
 *
 * The answer is "complete" only if every reference reachable from every
 * signature has exactly one definition that was fully understood. Otherwise it
 * is "cannot_verify": any paths listed are real, but there may be others.
 */
import type { ContractInterface, Definition, FunctionSignature, TypeRef } from "./model.js";

/** One hop from a signature towards the chosen type. */
export interface Step {
  text: string;
  /** The named type this hop looks inside, when it is a member of one. */
  inside?: string;
}

export interface Path {
  function: string;
  direction: "input" | "output";
  /** The parameter name, or "result". */
  root: string;
  steps: Step[];
  /** Types on the way that can contain themselves, so the path also repeats. */
  recursive: string[];
}

export type ProblemCode =
  | "unknown_type"
  | "missing_definition"
  | "ambiguous_definition"
  | "ambiguous_function"
  | "untyped_error"
  | "too_many_paths";

export interface Problem {
  code: ProblemCode;
  message: string;
}

export interface Reach {
  type: string;
  verdict: "complete" | "cannot_verify";
  paths: Path[];
  problems: Problem[];
  /** True statements that do not affect completeness. */
  notes: string[];
}

export const LIMITS = { paths: 2000, steps: 200_000 };

/** A signature slot: one input or one result. */
interface Slot {
  function: string;
  direction: "input" | "output";
  root: string;
  type: TypeRef;
}

export function slots(functions: FunctionSignature[]): Slot[] {
  return functions.flatMap((fn) => [
    ...fn.inputs.map((input) => ({
      function: fn.name,
      direction: "input" as const,
      root: input.name,
      type: input.type,
    })),
    ...fn.outputs.map((type, i) => ({
      function: fn.name,
      direction: "output" as const,
      root: fn.outputs.length === 1 ? "result" : `result ${i}`,
      type,
    })),
  ]);
}

/** The types written directly inside a container, with how a path reads. */
function children(type: TypeRef): [string, TypeRef][] {
  switch (type.kind) {
    case "option":
      return [["optional value", type.value]];
    case "result":
      return [
        ["ok value", type.ok],
        ["error value", type.err],
      ];
    case "vec":
      return [["each item", type.item]];
    case "map":
      return [
        ["each key", type.key],
        ["each value", type.value],
      ];
    case "tuple":
      return type.items.map((item, i) => [`item ${i}`, item]);
    default:
      return [];
  }
}

/** Every named type and marker written anywhere in a type, without expanding names. */
function mentions(type: TypeRef): { names: string[]; val: boolean; error: boolean } {
  const found = { names: [] as string[], val: false, error: false };
  const walk = (node: TypeRef): void => {
    if (node.kind === "named") found.names.push(node.name);
    else if (node.kind === "val") found.val = true;
    else if (node.kind === "error") found.error = true;
    else children(node).forEach(([, child]) => walk(child));
  };
  walk(type);
  return found;
}

/** The single definition of a name, or undefined if missing or conflicting. */
export function definitionOf(spec: ContractInterface, name: string): Definition | undefined {
  const all = spec.definitions.get(name);
  return all?.length === 1 ? all[0] : undefined;
}

/** Follows names from some starting types, returning every name met. */
function closure(spec: ContractInterface, start: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...start];
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    if (seen.has(name)) continue;
    seen.add(name);
    for (const member of definitionOf(spec, name)?.members ?? []) {
      queue.push(...mentions(member.type).names);
    }
  }
  return seen;
}

/** Names whose definitions lead to the target through one or more members. */
function leadingTo(spec: ContractInterface, target: string): Set<string> {
  const users = new Map<string, string[]>();
  for (const name of spec.definitions.keys()) {
    for (const member of definitionOf(spec, name)?.members ?? []) {
      for (const used of mentions(member.type).names) {
        users.set(used, [...(users.get(used) ?? []), name]);
      }
    }
  }
  const leading = new Set<string>([target]);
  const queue = [target];
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    for (const user of users.get(name) ?? []) {
      if (!leading.has(user)) {
        leading.add(user);
        queue.push(user);
      }
    }
  }
  return leading;
}

/** Everything that stops the list of paths from being known to be complete. */
function problemsFor(spec: ContractInterface, target: string): Problem[] {
  const problems: Problem[] = [];
  const all = slots(spec.functions);
  const written = all.map((slot) => ({ slot, ...mentions(slot.type) }));
  const reachable = closure(spec, [target, ...written.flatMap((entry) => entry.names)]);

  for (const name of [...reachable].sort()) {
    const count = spec.definitions.get(name)?.length ?? 0;
    if (count === 0) {
      problems.push({
        code: name === target ? "unknown_type" : "missing_definition",
        message: `"${name}" is referred to but the interface does not define it.`,
      });
    } else if (count > 1) {
      problems.push({
        code: "ambiguous_definition",
        message: `"${name}" has ${count} definitions that disagree.`,
      });
    }
  }

  const names = spec.functions.map((fn) => fn.name);
  for (const name of new Set(names.filter((n, i) => names.indexOf(n) !== i))) {
    problems.push({
      code: "ambiguous_function",
      message: `The function "${name}" is declared more than once.`,
    });
  }

  // Contracts built with older SDKs write a type named Error, and often any
  // error enum, as the built-in "error" type, which names nothing.
  if (target === "Error" || definitionOf(spec, target)?.category === "error enum") {
    const usesError =
      written.some((entry) => entry.error) ||
      [...reachable].some((name) =>
        definitionOf(spec, name)?.members.some((member) => mentions(member.type).error),
      );
    if (usesError) {
      problems.push({
        code: "untyped_error",
        message: `Some signatures use the built-in "error" type, which does not say whether it means "${target}".`,
      });
    }
  }
  return problems;
}

function notesFor(spec: ContractInterface, target: string): string[] {
  const notes: string[] = [];
  const untyped = slots(spec.functions).filter((slot) => mentions(slot.type).val);
  if (untyped.length > 0) {
    const places = untyped.map((slot) => `${slot.function} (${slot.root})`).join(", ");
    notes.push(`Untyped "val" appears in ${places}. It declares no named type.`);
  }
  if (definitionOf(spec, target)?.category === "error enum") {
    notes.push("A contract can raise error codes that no signature declares.");
  }
  if (spec.repeats > 0) {
    notes.push(`${spec.repeats} identical repeated definition(s) were counted once.`);
  }
  return notes;
}

export function reach(spec: ContractInterface, target: string): Reach {
  const problems = problemsFor(spec, target);
  if (!spec.definitions.has(target) && !problems.some((p) => p.code === "unknown_type")) {
    problems.push({ code: "unknown_type", message: `The interface does not define "${target}".` });
  }

  const leading = leadingTo(spec, target);
  const cyclic = new Set(
    [...spec.definitions.keys()].filter((name) => {
      const inner = definitionOf(spec, name)?.members.flatMap((m) => mentions(m.type).names);
      return closure(spec, inner ?? []).has(name);
    }),
  );
  const paths: Path[] = [];
  let budget = LIMITS.steps;
  let truncated = false;

  const walk = (slot: Slot, type: TypeRef, steps: Step[], open: string[]): void => {
    if (truncated) return;
    budget -= 1;
    if (budget < 0) {
      truncated = true;
      return;
    }
    if (type.kind !== "named") {
      for (const [text, child] of children(type)) walk(slot, child, [...steps, { text }], open);
      return;
    }
    if (type.name === target) {
      if (paths.length >= LIMITS.paths) {
        truncated = true;
        return;
      }
      const through = [...open, target].filter((name) => cyclic.has(name));
      const { function: fn, direction, root } = slot;
      paths.push({ function: fn, direction, root, steps, recursive: through });
      return;
    }
    // Stop at a type already open: anything beyond it was reachable without the loop.
    if (!leading.has(type.name) || open.includes(type.name)) return;
    for (const member of definitionOf(spec, type.name)?.members ?? []) {
      const step = { text: member.step, inside: type.name };
      walk(slot, member.type, [...steps, step], [...open, type.name]);
    }
  };

  for (const slot of slots(spec.functions)) walk(slot, slot.type, [], []);

  if (truncated) {
    problems.push({
      code: "too_many_paths",
      message: `There are too many paths to list in full (limit ${LIMITS.paths}).`,
    });
  }
  return {
    type: target,
    verdict: problems.length === 0 ? "complete" : "cannot_verify",
    paths,
    problems,
    notes: notesFor(spec, target),
  };
}
