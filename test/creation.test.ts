import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { checkCreation, type CreationRecord } from "../src/chain/creation.js";

const fixture = JSON.parse(await readFile("fixtures/creation.json", "utf8")) as {
  record: CreationRecord;
  transaction: object;
};
const horizon: typeof fetch = async () => Response.json(fixture.transaction);
const check = (change: Partial<CreationRecord> = {}, fetcher = horizon) =>
  checkCreation({ ...fixture.record, ...change }, { fetch: fetcher });

test("the recorded transaction is shown to have created the contract", async () => {
  assert.equal((await check()).status, "confirmed");
});

test("another contract ID or other code does not match", async () => {
  const other = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
  assert.equal((await check({ contractId: other })).status, "mismatch");
  assert.equal((await check({ wasmHash: "00".repeat(32) })).status, "mismatch");
});

test("an unreachable Horizon is not a confirmation", async () => {
  const down: typeof fetch = async () => new Response("", { status: 500 });
  assert.equal((await check({}, down)).status, "unavailable");
});
