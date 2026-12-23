import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { interfaceFromWasm } from "../src/spec/decode.js";
import { pathText, signatureText } from "../src/spec/describe.js";
import { EXPERIMENTS } from "../src/spec/experiment.js";
import { LIMITS, reach, type Reach } from "../src/spec/reach.js";
import { contract, named, struct, u32 } from "./support.js";

const load = async (name: string) =>
  interfaceFromWasm(await readFile(`fixtures/type_tray_${name}.wasm`));
const texts = (answer: Reach) => answer.paths.map(pathText);
const codes = (answer: Reach) => answer.problems.map((problem) => problem.code);
const lane = struct("Lane", {});

test("Lane reaches label's input and preferred's result, and not status", async () => {
  const teaching = await load("teaching");
  assert.deepEqual(teaching.functions.map(signatureText).sort(), [
    "label(job: Job) -> symbol",
    "preferred(copies: u32) -> option<Lane>",
    "status(report: Report) -> u32",
  ]);
  const answer = reach(teaching, "Lane");
  assert.equal(answer.verdict, "complete");
  assert.deepEqual(texts(answer), ["label → job → lane", "preferred → result → optional value"]);
});

test("removing or redirecting a reference changes the local result", async () => {
  const teaching = await load("teaching");
  const after = (id: string) =>
    reach(EXPERIMENTS.find((item) => item.id === id)!.apply(teaching), "Lane");

  for (const id of ["remove", "redirect"]) {
    assert.deepEqual(texts(after(id)), ["preferred → result → optional value"]);
    assert.equal(after(id).verdict, "complete");
  }
  assert.equal(after("missing").verdict, "cannot_verify");
  assert.deepEqual(codes(after("missing")), ["missing_definition"]);
  assert.equal(reach(teaching, "Lane").paths.length, 2, "the original is not edited");
});

test("every contract-spec shape is walked, including cycles", async () => {
  const shapes = await load("shapes");
  const answer = reach(shapes, "Ink");
  assert.equal(answer.verdict, "complete");
  for (const expected of [
    "lock → chase → formes → each item → ink",
    "depth → fold → ink",
    "count → run → by_ink → each key",
    "count → run → by_ink → each value → each item → field 0",
    "count → run → pair → item 0",
    "count → run → sheets → each item → case Printed → field 0",
    "count → run → sheets → each item → case Mixed, value 1 → field 0",
    "first → result → ok value → case Mixed, value 0",
    "split → result → item 1 → optional value → field 0",
    "group → result → each value → each item → field 0",
  ]) {
    assert.ok(texts(answer).includes(expected), expected);
  }
  assert.equal(answer.paths.length, 23);
  assert.deepEqual(texts(reach(shapes, "PressError")), ["first → result → error value"]);
  assert.match(answer.notes.join(), /accept \(anything\)/);
});

test("a recursive type is reported once and marked as repeating", () => {
  const tree = struct("Tree", { leaf: named("Lane"), more: { kind: "vec", item: named("Tree") } });
  const answer = reach(contract({ grow: named("Tree") }, [tree, lane]), "Lane");
  assert.deepEqual(texts(answer), ["grow → x → leaf"]);
  assert.deepEqual(answer.paths[0]!.recursive, ["Tree"]);
  assert.equal(answer.verdict, "complete");
});

test("an undefined type anywhere in a signature prevents a complete answer", () => {
  const spec = contract({ a: named("Lane"), b: named("Ghost") }, [lane]);
  const answer = reach(spec, "Lane");
  assert.equal(answer.verdict, "cannot_verify");
  assert.deepEqual(codes(answer), ["missing_definition"]);
  assert.deepEqual(texts(answer), ["a → x"], "confirmed paths are still listed");
});

test("definitions that disagree are ambiguous", () => {
  const spec = contract({ a: named("Job") }, [
    struct("Job", { lane: named("Lane") }),
    struct("Job", { lane: u32 }),
    lane,
  ]);
  const answer = reach(spec, "Lane");
  assert.deepEqual(codes(answer), ["ambiguous_definition"]);
  assert.equal(answer.verdict, "cannot_verify");
});

test("a type the interface never mentions cannot be verified", () => {
  assert.deepEqual(codes(reach(contract({}, []), "Nope")), ["unknown_type"]);
});

test("the built-in error type makes an error enum lookup unverifiable", () => {
  const failures = { ...struct("Failure", {}), category: "error enum" as const };
  const spec = contract({ a: { kind: "result", ok: u32, err: { kind: "error" } } }, [
    failures,
    lane,
  ]);
  assert.deepEqual(codes(reach(spec, "Failure")), ["untyped_error"]);
  assert.equal(reach(spec, "Lane").verdict, "complete");
});

test("a plain field with a similar name does not count", () => {
  const report = struct("Report", { lane: { kind: "scalar", name: "string" } });
  const answer = reach(contract({ status: named("Report") }, [report, lane]), "Lane");
  assert.deepEqual(answer.paths, []);
  assert.equal(answer.verdict, "complete");
});

test("more paths than can be listed is never called complete", () => {
  const levels = Array.from({ length: 14 }, (_, i) => {
    const next = named(i === 13 ? "Lane" : `L${i + 1}`);
    return struct(`L${i}`, { left: next, right: next });
  });
  const answer = reach(contract({ a: named("L0") }, [...levels, lane]), "Lane");
  assert.equal(answer.paths.length, LIMITS.paths);
  assert.deepEqual(codes(answer), ["too_many_paths"]);
});
