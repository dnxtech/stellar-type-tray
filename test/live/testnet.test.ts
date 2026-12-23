/** Reads the recorded deployments from public Testnet. Needs a network. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkCreation } from "../../src/chain/creation.js";
import { DEPLOYMENT } from "../../src/chain/deployment.js";
import { readContract } from "../../src/chain/read.js";
import { pathText } from "../../src/spec/describe.js";
import { reach } from "../../src/spec/reach.js";

/** Sixty days of five-second ledgers, the least that covers judging. */
const SIXTY_DAYS = 60 * 17_280;

for (const name of ["teaching", "shapes"] as const) {
  const record = DEPLOYMENT[name];

  test(`${name}: the live contract runs the recorded code and stays alive`, async () => {
    const read = await readContract(record.contractId);
    assert.equal(read.wasmHash, record.wasmHash);
    assert.ok(record.instanceLiveUntilLedger - record.createLedger > SIXTY_DAYS);
    assert.ok(read.instanceLiveUntilLedger >= record.instanceLiveUntilLedger);
    assert.ok(read.codeLiveUntilLedger >= record.codeLiveUntilLedger);
  });

  test(`${name}: the recorded transaction created the contract`, async () => {
    const check = await checkCreation(record);
    assert.equal(check.status, "confirmed", JSON.stringify(check));
  });
}

test("the deployed teaching interface gives the two Lane paths", async () => {
  const read = await readContract(DEPLOYMENT.teaching.contractId);
  const answer = reach(read.spec, "Lane");
  assert.equal(answer.verdict, "complete");
  assert.deepEqual(answer.paths.map(pathText), [
    "label → job → lane",
    "preferred → result → optional value",
  ]);
});
