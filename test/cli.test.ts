import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../src/cli/run.js";

async function cli(...args: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await run(args, { out: (l) => out.push(l), err: (l) => err.push(l) });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

const teaching = "fixtures/type_tray_teaching.wasm";

test("reach prints machine-readable paths and exits 0 when complete", async () => {
  const result = await cli("reach", "--wasm", teaching, "Lane", "--json");
  assert.equal(result.code, 0);
  const report = JSON.parse(result.out);
  assert.equal(report.source.kind, "local file");
  assert.equal(report.complete, true);
  assert.deepEqual(report.functionsReaching, ["label", "preferred"]);
});

test("reach exits 2 when it cannot verify", async () => {
  const result = await cli("reach", "--wasm", teaching, "Nothing");
  assert.equal(result.code, 2);
  assert.match(result.out, /CANNOT VERIFY/);
});

test("types lists the declared types", async () => {
  const result = await cli("types", "--wasm", teaching);
  assert.match(result.out, /Lane {2}\[union\]/);
});

test("usage mistakes exit 1", async () => {
  assert.equal((await cli("reach", "--wasm", teaching)).code, 1);
  assert.equal((await cli("bogus")).code, 1);
  assert.equal((await cli("types", "not-a-contract")).code, 1);
});
