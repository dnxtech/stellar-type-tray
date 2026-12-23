import assert from "node:assert/strict";
import { test } from "node:test";
import { STALE_AFTER_MS, isFresh, readContract } from "../src/chain/read.js";
import { fakeRpc, recording, type Recording } from "./support.js";

const read = (data: Recording, id = data.contracts.teaching) =>
  readContract(id, { fetch: fakeRpc(data), now: () => 1000 });

const entryKeys = (data: Recording) => Object.keys(data.entries);

test("a live read checks the code hash and decodes the interface", async () => {
  const data = await recording();
  const live = await read(data);
  assert.equal(live.spec.functions.length, 3);
  assert.equal(live.ledger, data.latestLedger);
});

test("a read goes stale", async () => {
  const live = await read(await recording());
  assert.ok(isFresh(live, 1000 + STALE_AFTER_MS - 1));
  assert.ok(!isFresh(live, 1000 + STALE_AFTER_MS));
});

test("a missing contract is not shown", async () => {
  const data = { ...(await recording()), entries: {} };
  await assert.rejects(read(data), { reason: "not_found" });
});

test("an expired entry is archived, not live", async () => {
  const data = await recording();
  for (const entry of Object.values(data.entries)) entry.liveUntilLedgerSeq = 0;
  await assert.rejects(read(data), { reason: "archived" });
});

test("code that does not match the named hash is refused", async () => {
  const data = await recording();
  const [, teachingCode, , shapesCode] = entryKeys(data);
  data.entries[teachingCode!] = data.entries[shapesCode!]!;
  await assert.rejects(read(data), { reason: "integrity" });
});

test("a built-in asset contract publishes no interface", async () => {
  const data = await recording();
  await assert.rejects(read(data, data.contracts.asset), { reason: "unsupported" });
});

test("a failing server and a bad ID are reported as such", async () => {
  const data = await recording();
  const down: typeof fetch = async () => new Response("", { status: 503 });
  await assert.rejects(readContract(data.contracts.teaching, { fetch: down }), {
    reason: "network",
  });
  await assert.rejects(read(data, "CNOTACONTRACT"), { reason: "invalid_id" });
});
