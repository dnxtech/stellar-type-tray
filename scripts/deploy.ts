/**
 * Deploys the teaching and shapes contracts to Testnet, extends their lifetime
 * and rewrites deployments/testnet.json. Run it again after a Testnet reset:
 *
 *   npm run deploy:testnet
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  SorobanDataBuilder,
  TransactionBuilder,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { TESTNET } from "../src/chain/network.js";

/** About 115 days of five-second ledgers: well past the judging period. */
const EXTEND_TO_LEDGERS = 2_000_000;
const KEY_FILE = resolve(process.env.TYPE_TRAY_KEY_FILE ?? "../.keys/type-tray-deployer.secret");
const OUTPUT = "deployments/testnet.json";

const server = new rpc.Server(TESTNET.rpcUrl);

async function loadOrCreateKey(): Promise<Keypair> {
  if (existsSync(KEY_FILE)) {
    return Keypair.fromSecret((await readFile(KEY_FILE, "utf8")).trim());
  }
  const keypair = Keypair.random();
  await mkdir(dirname(KEY_FILE), { recursive: true, mode: 0o700 });
  await writeFile(KEY_FILE, `${keypair.secret()}\n`, { mode: 0o600 });
  await chmod(KEY_FILE, 0o600);
  console.log(`Created a throwaway Testnet key at ${KEY_FILE}`);
  return keypair;
}

async function fundIfMissing(publicKey: string): Promise<void> {
  try {
    await server.getAccount(publicKey);
  } catch {
    const response = await fetch(`${TESTNET.friendbotUrl}?addr=${publicKey}`);
    if (!response.ok) throw new Error(`Friendbot refused: HTTP ${response.status}`);
  }
}

async function submit(
  keypair: Keypair,
  operation: xdr.Operation,
  footprint?: xdr.LedgerKey[],
): Promise<{ hash: string; ledger: number; createdAt: number }> {
  const account = await server.getAccount(keypair.publicKey());
  const builder = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: TESTNET.passphrase,
  })
    .addOperation(operation)
    .setTimeout(120);
  if (footprint) {
    builder.setSorobanData(new SorobanDataBuilder().setReadOnly(footprint).build());
  }
  const prepared = await server.prepareTransaction(builder.build());
  prepared.sign(keypair);
  const sent = await server.sendTransaction(prepared);
  if (sent.status !== "PENDING") {
    throw new Error(`Submission failed with status ${sent.status} (${sent.hash})`);
  }
  const result = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`Transaction ${sent.hash} ended as ${result.status}`);
  }
  return { hash: sent.hash, ledger: result.ledger, createdAt: result.createdAt };
}

function codeKey(wasmHash: Buffer): xdr.LedgerKey {
  return xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: wasmHash }));
}

async function liveUntil(key: xdr.LedgerKey): Promise<number> {
  const { entries } = await server.getLedgerEntries(key);
  const ledger = entries[0]?.liveUntilLedgerSeq;
  if (ledger === undefined) throw new Error("A deployed ledger entry could not be read back");
  return ledger;
}

async function deploy(keypair: Keypair, wasmPath: string) {
  const wasm = await readFile(wasmPath);
  const wasmHash = createHash("sha256").update(wasm).digest();
  const upload = await submit(keypair, Operation.uploadContractWasm({ wasm }));

  const salt = randomBytes(32);
  const create = await submit(
    keypair,
    Operation.createCustomContract({
      address: new Address(keypair.publicKey()),
      wasmHash,
      salt,
    }),
  );
  const contractId = contractIdFor(keypair.publicKey(), salt);
  const instanceKey = new Contract(contractId).getFootprint();

  const keys = [instanceKey, codeKey(wasmHash)];
  const extend = await submit(
    keypair,
    Operation.extendFootprintTtl({ extendTo: EXTEND_TO_LEDGERS }),
    keys,
  );

  return {
    contractId,
    wasmHash: wasmHash.toString("hex"),
    uploadTx: upload.hash,
    createTx: create.hash,
    createLedger: create.ledger,
    createdAt: new Date(create.createdAt * 1000).toISOString(),
    extendTtlTx: extend.hash,
    instanceLiveUntilLedger: await liveUntil(instanceKey),
    codeLiveUntilLedger: await liveUntil(codeKey(wasmHash)),
  };
}

function contractIdFor(deployer: string, salt: Buffer): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: createHash("sha256").update(TESTNET.passphrase).digest(),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: new Address(deployer).toScAddress(),
          salt,
        }),
      ),
    }),
  );
  return Address.contract(createHash("sha256").update(preimage.toXdr()).digest()).toString();
}

const keypair = await loadOrCreateKey();
await fundIfMissing(keypair.publicKey());
const record = {
  network: "testnet",
  deployer: keypair.publicKey(),
  teaching: await deploy(keypair, "fixtures/type_tray_teaching.wasm"),
  shapes: await deploy(keypair, "fixtures/type_tray_shapes.wasm"),
};
await writeFile(OUTPUT, `${JSON.stringify(record, null, 2)}\n`);
console.log(`Wrote ${OUTPUT}`);
console.log(JSON.stringify(record, null, 2));
