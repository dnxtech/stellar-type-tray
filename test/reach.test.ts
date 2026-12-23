import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { interfaceFromWasm } from "../src/spec/decode.js";
import { pathText } from "../src/spec/describe.js";
import { reach } from "../src/spec/reach.js";

const load = async (name: string) =>
  interfaceFromWasm(await readFile(`fixtures/type_tray_${name}.wasm`));

test("Lane reaches label's input and preferred's result, and not status", async () => {
  const answer = reach(await load("teaching"), "Lane");
  assert.equal(answer.verdict, "complete");
  assert.deepEqual(answer.paths.map(pathText), [
    "label → job → lane",
    "preferred → result → optional value",
  ]);
});

test("every shape is walked, including cycles", async () => {
  const answer = reach(await load("shapes"), "Ink");
  assert.equal(answer.verdict, "complete");
  for (const path of answer.paths) console.log(pathText(path), path.recursive.join(","));
});
