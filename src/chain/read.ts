/** A live read of one contract's executable and published interface. */
import { Contract, StrKey } from "@stellar/stellar-sdk/base";
import {
  ContractExecutable,
  LedgerEntryData,
  LedgerKey,
  LedgerKeyContractCode,
} from "@stellar/stellar-sdk/xdr";
import { UnreadableInterface, interfaceFromWasm } from "../spec/decode.js";
import type { ContractInterface } from "../spec/model.js";
import { TESTNET } from "./network.js";

/** How long a read may be shown as live. */
export const STALE_AFTER_MS = 120_000;
const TIMEOUT_MS = 15_000;

export type ReadFailure =
  "invalid_id" | "network" | "not_found" | "archived" | "unsupported" | "integrity";

/** Why nothing about this contract can be shown as live. */
export class ReadError extends Error {
  override name = "ReadError";
  constructor(
    readonly reason: ReadFailure,
    message: string,
  ) {
    super(message);
  }
}

export interface LiveRead {
  contractId: string;
  wasmHash: string;
  /** The latest ledger the RPC server had when it answered. */
  ledger: number;
  readAt: number;
  instanceLiveUntilLedger: number;
  codeLiveUntilLedger: number;
  spec: ContractInterface;
}

interface LedgerEntry {
  xdr: string;
  liveUntilLedgerSeq?: number;
}

export interface ReadOptions {
  rpcUrl?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export function isFresh(read: LiveRead, now = Date.now()): boolean {
  return now - read.readAt < STALE_AFTER_MS;
}

async function ledgerEntry(
  key: LedgerKey,
  what: string,
  options: ReadOptions,
): Promise<{ entry: LedgerEntry & { liveUntilLedgerSeq: number }; latestLedger: number }> {
  let body: { result?: { entries?: LedgerEntry[]; latestLedger: number } };
  try {
    const response = await (options.fetch ?? fetch)(options.rpcUrl ?? TESTNET.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getLedgerEntries",
        params: { keys: [key.toXdr("base64")] },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    body = await response.json();
  } catch (error) {
    throw new ReadError("network", `Testnet RPC could not be read (${(error as Error).message}).`);
  }
  if (!body.result) throw new ReadError("network", "Testnet RPC returned an error.");
  const { entries, latestLedger } = body.result;
  const entry = entries?.[0];
  if (!entry) {
    throw new ReadError("not_found", `Testnet has no live ${what}. It may not exist or was reset.`);
  }
  const liveUntil = entry.liveUntilLedgerSeq;
  if (liveUntil === undefined || liveUntil < latestLedger) {
    throw new ReadError("archived", `The ${what} has expired and is archived.`);
  }
  return { entry: { ...entry, liveUntilLedgerSeq: liveUntil }, latestLedger };
}

function executableOf(data: string): ContractExecutable {
  const entry = LedgerEntryData.fromXdr(data, "base64");
  if (entry.type !== "contractData" || entry.contractData.val.type !== "scvContractInstance") {
    throw new ReadError("integrity", "The RPC answer is not a contract instance.");
  }
  return entry.contractData.val.instance.executable;
}

const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export async function readContract(
  contractId: string,
  options: ReadOptions = {},
): Promise<LiveRead> {
  if (!StrKey.isValidContract(contractId)) {
    throw new ReadError(
      "invalid_id",
      "That is not a contract ID. It starts with C and has 56 characters.",
    );
  }
  const instance = await ledgerEntry(
    new Contract(contractId).getFootprint(),
    "contract instance",
    options,
  );
  const executable = executableOf(instance.entry.xdr);
  if (executable.type === "contractExecutableStellarAsset") {
    throw new ReadError(
      "unsupported",
      "This is a built-in asset contract. It publishes no interface on chain.",
    );
  }
  if (executable.type !== "contractExecutableWasm") {
    throw new ReadError(
      "unsupported",
      "This contract points to an executable Type Tray cannot follow.",
    );
  }
  const wasmHash = executable.value.toXdrObject();
  const key = LedgerKey.contractCode(new LedgerKeyContractCode({ hash: wasmHash }));
  const code = await ledgerEntry(key, "contract code", options);
  const entry = LedgerEntryData.fromXdr(code.entry.xdr, "base64");
  if (entry.type !== "contractCode") {
    throw new ReadError("integrity", "The RPC answer is not contract code.");
  }
  const wasm = new Uint8Array(entry.contractCode.code);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", wasm));
  if (hex(digest) !== hex(new Uint8Array(wasmHash))) {
    throw new ReadError(
      "integrity",
      "The code returned does not match the hash the contract names.",
    );
  }
  let spec: ContractInterface;
  try {
    spec = await interfaceFromWasm(wasm);
  } catch (error) {
    if (error instanceof UnreadableInterface) throw new ReadError("unsupported", error.message);
    throw error;
  }
  return {
    contractId,
    wasmHash: hex(digest),
    ledger: code.latestLedger,
    readAt: (options.now ?? Date.now)(),
    instanceLiveUntilLedger: instance.entry.liveUntilLedgerSeq,
    codeLiveUntilLedger: code.entry.liveUntilLedgerSeq,
    spec,
  };
}
