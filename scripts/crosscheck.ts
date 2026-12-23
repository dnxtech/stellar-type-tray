/**
 * Compares Type Tray with an independent reading of real Testnet contracts.
 *
 * The other side gets each interface from the Stellar CLI
 * (`stellar contract info interface`) and finds what reaches a type with its
 * own, much cruder rule. The two must agree on which inputs and results carry
 * each type. Needs the Stellar CLI and a network.
 *
 *   npm run crosscheck            the contracts in scripts/real-contracts.json
 *   npm run crosscheck -- 200     those, plus a sample from Stellar Expert
 */
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { TESTNET } from "../src/chain/network.js";
import { ReadError, readContract } from "../src/chain/read.js";
import { reach } from "../src/spec/reach.js";

type Json = string | { [key: string]: unknown };

interface CliEntry {
  function_v0?: {
    name: string;
    inputs: { name: string; type_: Json; type: Json }[];
    outputs: Json[];
  };
  [kind: string]: unknown;
}

/** Every user type named anywhere inside a CLI JSON fragment. */
function namesIn(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) namesIn(item, found);
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (key === "udt") found.push((item as { name: string }).name);
      else namesIn(item, found);
    }
  }
  return found;
}

function otherAnswer(entries: CliEntry[]) {
  const types = new Map<string, string[]>();
  const slots: { key: string; names: string[] }[] = [];
  for (const entry of entries) {
    const [kind, body] = Object.entries(entry)[0]!;
    if (kind === "function_v0") {
      const fn = entry.function_v0!;
      for (const input of fn.inputs) {
        slots.push({ key: `${fn.name}/${input.name}`, names: namesIn(input.type) });
      }
      for (const output of fn.outputs) {
        slots.push({ key: `${fn.name}/result`, names: namesIn(output) });
      }
    } else if (kind.startsWith("udt_")) {
      const type = body as { name: string };
      types.set(type.name, [...(types.get(type.name) ?? []), ...namesIn(body)]);
    }
  }
  const reaching = (target: string): string[] => {
    const set = new Set([target]);
    for (let grew = true; grew;) {
      grew = false;
      for (const [name, used] of types) {
        if (!set.has(name) && used.some((other) => set.has(other))) {
          set.add(name);
          grew = true;
        }
      }
    }
    const keys = slots.filter((slot) => slot.names.some((n) => set.has(n))).map((slot) => slot.key);
    return [...new Set(keys)].sort();
  };
  return { types: [...types.keys()], reaching };
}

async function sample(count: number): Promise<string[]> {
  const ids: string[] = [];
  const codes = new Set<string>();
  let path = "/explorer/testnet/contract?order=desc&limit=200";
  for (let page = 0; page < 40 && ids.length < count; page += 1) {
    const response = await fetch(`https://api.stellar.expert${path}`);
    if (!response.ok) break;
    const body = (await response.json()) as {
      _links: { next: { href: string } };
      _embedded: { records: { contract: string; wasm?: string }[] };
    };
    for (const record of body._embedded.records) {
      if (record.wasm && !codes.has(record.wasm) && ids.length < count) {
        codes.add(record.wasm);
        ids.push(record.contract);
      }
    }
    path = body._links.next.href;
  }
  return ids;
}

const listed = JSON.parse(await readFile("scripts/real-contracts.json", "utf8")) as {
  id: string;
  name: string;
}[];
const extra = Number(process.argv[2] ?? 0);
const targets = [...listed, ...(await sample(extra)).map((id) => ({ id, name: "sampled" }))];

const tally = { contracts: 0, types: 0, complete: 0, cannotVerify: 0, unread: 0, disagreed: 0 };
const reasons = new Map<string, number>();
const rows: string[] = [];
for (const { id, name } of targets) {
  let read;
  let entries: CliEntry[];
  try {
    read = await readContract(id);
    const output = execFileSync(
      "stellar",
      ["contract", "info", "interface", "--id", id, "--network", "testnet", "--output", "json"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 },
    );
    entries = JSON.parse(output) as CliEntry[];
  } catch (error) {
    tally.unread += 1;
    const reason = error instanceof ReadError ? `read: ${error.reason}` : "CLI could not read it";
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    if (name !== "sampled") rows.push(`| ${name} | \`${id}\` | ${reason} |`);
    continue;
  }
  const other = otherAnswer(entries);
  tally.contracts += 1;
  let unverified = 0;
  let paths = 0;
  for (const type of new Set([...other.types, ...read.spec.definitions.keys()])) {
    const answer = reach(read.spec, type);
    tally.types += 1;
    paths += answer.paths.length;
    const mine = [...new Set(answer.paths.map((p) => `${p.function}/${p.root}`))].sort();
    const theirs = other.reaching(type);
    if (answer.verdict === "complete") tally.complete += 1;
    else {
      tally.cannotVerify += 1;
      unverified += 1;
      for (const problem of answer.problems) {
        reasons.set(problem.code, (reasons.get(problem.code) ?? 0) + 1);
      }
    }
    if (JSON.stringify(mine) !== JSON.stringify(theirs)) {
      tally.disagreed += 1;
      console.log(`DISAGREE ${id} ${type}\n  type-tray ${mine}\n  other     ${theirs}`);
    }
  }
  if (name !== "sampled") {
    rows.push(
      `| ${name} | [\`${id.slice(0, 8)}…\`](${TESTNET.explorerUrl}/contract/${id}) | ` +
        `${read.spec.functions.length} functions, ${read.spec.definitions.size} types, ` +
        `${paths} paths, ${unverified} cannot verify |`,
    );
  }
}
console.log(rows.join("\n"));
console.log(tally, Object.fromEntries(reasons));
await writeFile(
  "dist/crosscheck.json",
  JSON.stringify({ tally, reasons: Object.fromEntries(reasons), rows }, null, 2),
);
process.exitCode = tally.disagreed > 0 ? 1 : 0;
