/**
 * Checks, from Horizon's copy of the transaction, that the recorded creation
 * transaction really created the recorded contract instance. Horizon keeps
 * transactions long after RPC drops them.
 */
import { Address } from "@stellar/stellar-sdk/base";
import {
  HashIdPreimage,
  HashIdPreimageContractId,
  TransactionEnvelope,
} from "@stellar/stellar-sdk/xdr";
import type { ContractIdPreimage, HostFunction } from "@stellar/stellar-sdk/xdr";
import { TESTNET } from "./network.js";

export interface CreationRecord {
  contractId: string;
  wasmHash: string;
  createTx: string;
}

export type CreationCheck =
  | { status: "confirmed"; ledger: number; createdAt: string }
  | { status: "mismatch"; reason: string }
  | { status: "unavailable"; reason: string };

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)));
}

async function contractIdOf(preimage: ContractIdPreimage): Promise<string> {
  const networkId = await sha256(new TextEncoder().encode(TESTNET.passphrase));
  const wrapped = HashIdPreimage.envelopeTypeContractId(
    new HashIdPreimageContractId({ networkId, contractIdPreimage: preimage }),
  );
  const id = await sha256(wrapped.toXdr());
  return Address.contract(id as Parameters<typeof Address.contract>[0]).toString();
}

function createdBy(fn: HostFunction) {
  if (fn.type === "hostFunctionTypeCreateContract") return fn.createContract;
  if (fn.type === "hostFunctionTypeCreateContractV2") return fn.createContractV2;
  return undefined;
}

export async function checkCreation(
  record: CreationRecord,
  options: { horizonUrl?: string; fetch?: typeof fetch } = {},
): Promise<CreationCheck> {
  let tx: { successful: boolean; envelope_xdr: string; ledger: number; created_at: string };
  try {
    const base = options.horizonUrl ?? TESTNET.horizonUrl;
    const response = await (options.fetch ?? fetch)(`${base}/transactions/${record.createTx}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    tx = await response.json();
  } catch (error) {
    return {
      status: "unavailable",
      reason: `Horizon could not be read (${(error as Error).message}).`,
    };
  }
  if (!tx.successful) return { status: "mismatch", reason: "The transaction did not succeed." };
  const envelope = TransactionEnvelope.fromXdr(tx.envelope_xdr, "base64");
  if (envelope.type !== "envelopeTypeTx") {
    return { status: "mismatch", reason: "The transaction is not a plain contract creation." };
  }
  for (const operation of envelope.v1.tx.operations) {
    if (operation.body.type !== "invokeHostFunction") continue;
    const created = createdBy(operation.body.invokeHostFunctionOp.hostFunction);
    if (!created) continue;
    if ((await contractIdOf(created.contractIdPreimage)) !== record.contractId) continue;
    const executable = created.executable;
    const hash =
      executable.type === "contractExecutableWasm"
        ? Array.from(new Uint8Array(executable.value.toXdrObject()), (b) =>
            b.toString(16).padStart(2, "0"),
          ).join("")
        : "";
    if (hash !== record.wasmHash) {
      return { status: "mismatch", reason: "The instance was created with different code." };
    }
    return { status: "confirmed", ledger: tx.ledger, createdAt: tx.created_at };
  }
  return { status: "mismatch", reason: "The transaction did not create this contract." };
}
