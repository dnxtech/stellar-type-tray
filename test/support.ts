/**
 * Offline stand-ins for Testnet, built from answers recorded from the real
 * contracts (fixtures/rpc.json and fixtures/creation.json).
 */
import { readFile } from "node:fs/promises";
import type { ContractInterface, Definition, TypeRef } from "../src/spec/model.js";

export interface Recording {
  contracts: { teaching: string; shapes: string; asset: string };
  latestLedger: number;
  entries: Record<string, { key: string; xdr: string; liveUntilLedgerSeq?: number }>;
}

export async function recording(): Promise<Recording> {
  return JSON.parse(await readFile("fixtures/rpc.json", "utf8")) as Recording;
}

/** Answers getLedgerEntries from the recording. */
export function ledgerAnswer(data: Recording, requestBody: string) {
  const request = JSON.parse(requestBody) as { params: { keys: string[] } };
  const entry = data.entries[request.params.keys[0]!];
  return {
    jsonrpc: "2.0",
    id: 1,
    result: { entries: entry ? [entry] : [], latestLedger: data.latestLedger },
  };
}

export function fakeRpc(data: Recording): typeof fetch {
  return async (_url, init) => Response.json(ledgerAnswer(data, String(init?.body)));
}

export const named = (name: string): TypeRef => ({ kind: "named", name });
export const u32: TypeRef = { kind: "scalar", name: "u32" };

export function struct(name: string, fields: Record<string, TypeRef>): Definition {
  return {
    name,
    category: "struct",
    members: Object.entries(fields).map(([step, type]) => ({ step, type })),
    outline: Object.keys(fields),
  };
}

/** A small interface: each function takes one parameter named "x". */
export function contract(
  functions: Record<string, TypeRef>,
  definitions: Definition[],
): ContractInterface {
  const byName = new Map<string, Definition[]>();
  for (const definition of definitions) {
    byName.set(definition.name, [...(byName.get(definition.name) ?? []), definition]);
  }
  return {
    functions: Object.entries(functions).map(([name, type]) => ({
      name,
      inputs: [{ name: "x", type }],
      outputs: [],
    })),
    definitions: byName,
    repeats: 0,
  };
}
