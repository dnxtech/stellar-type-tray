import assert from "node:assert/strict";
import { test } from "node:test";
import { UnreadableInterface, interfaceFromWasm, SPEC_SECTION } from "../src/spec/decode.js";

/** An otherwise empty Wasm module carrying one custom section. */
function moduleWith(name: string, payload: number[]): Uint8Array {
  const label = [...new TextEncoder().encode(name)];
  const body = [label.length, ...label, ...payload];
  return new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 0, body.length, ...body]);
}

test("code that publishes no interface is unreadable", async () => {
  await assert.rejects(interfaceFromWasm(moduleWith("other", [])), /publishes no/);
});

test("bytes that are not Wasm are unreadable", async () => {
  await assert.rejects(interfaceFromWasm(new Uint8Array([1, 2, 3])), UnreadableInterface);
});

test("an entry of an unknown kind makes the whole interface unreadable", async () => {
  const unknownKind = [0, 0, 0, 99, 0, 0, 0, 0];
  await assert.rejects(
    interfaceFromWasm(moduleWith(SPEC_SECTION, unknownKind)),
    UnreadableInterface,
  );
});
