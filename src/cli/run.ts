/**
 * The command line. Exit status: 0 for a complete answer, 2 for "cannot
 * verify", 1 for a usage mistake.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { DEPLOYMENT } from "../chain/deployment.js";
import { ReadError, readContract } from "../chain/read.js";
import { UnreadableInterface, interfaceFromWasm } from "../spec/decode.js";
import { pathText, signatureText } from "../spec/describe.js";
import type { ContractInterface } from "../spec/model.js";
import { reach, type Reach } from "../spec/reach.js";
import { reachReport, type Source } from "../spec/report.js";

const USAGE = `Type Tray: where a type appears in a Stellar contract's published interface.

  type-tray types <contract> [--json]          list the declared types
  type-tray reach <contract> <Type> [--json]   list every input and result carrying a type

<contract> is a Testnet contract ID, or "teaching" or "shapes" for the recorded
examples. Use --wasm <file> instead to read a local build (not Testnet evidence).`;

export interface Output {
  out: (line: string) => void;
  err: (line: string) => void;
}

const EXAMPLES: Record<string, string> = {
  teaching: DEPLOYMENT.teaching.contractId,
  shapes: DEPLOYMENT.shapes.contractId,
};

async function load(
  contract: string | undefined,
  wasmFile: string | undefined,
): Promise<{ source: Source; spec: ContractInterface }> {
  if (wasmFile !== undefined) {
    const wasm = await readFile(wasmFile);
    const wasmHash = createHash("sha256").update(wasm).digest("hex");
    return { source: { kind: "local file", wasmHash }, spec: await interfaceFromWasm(wasm) };
  }
  const id = contract ?? "";
  const live = await readContract(EXAMPLES[id] ?? id);
  return {
    source: {
      kind: "testnet",
      contractId: live.contractId,
      wasmHash: live.wasmHash,
      ledger: live.ledger,
      readAt: new Date(live.readAt).toISOString(),
    },
    spec: live.spec,
  };
}

function sourceLine(source: Source): string {
  return source.kind === "testnet"
    ? `Testnet ${source.contractId}, Wasm ${source.wasmHash}, ledger ${source.ledger}`
    : `Local file (not Testnet evidence), Wasm ${source.wasmHash}`;
}

function typeList(spec: ContractInterface) {
  return [...spec.definitions.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, definitions]) => ({
      name,
      category: definitions.length > 1 ? "conflicting" : definitions[0]!.category,
      members: definitions[0]!.outline,
    }));
}

function printReach(spec: ContractInterface, answer: Reach, io: Output): void {
  const complete = answer.verdict === "complete";
  const count = new Set(answer.paths.map((path) => path.function)).size;
  io.out(
    complete
      ? `COMPLETE: ${answer.type} is carried by ${count} of ${spec.functions.length} function(s).`
      : `CANNOT VERIFY: the list for ${answer.type} may be missing paths.`,
  );
  for (const problem of answer.problems) io.out(`  ! ${problem.message}`);
  for (const fn of spec.functions) {
    const paths = answer.paths.filter((path) => path.function === fn.name);
    if (paths.length === 0) continue;
    io.out(`\n${signatureText(fn)}`);
    for (const path of paths) {
      const repeats = path.recursive.length > 0 ? "  (repeats: recursive)" : "";
      io.out(`  ${path.direction.padEnd(6)} ${pathText(path)}${repeats}`);
    }
  }
  if (answer.notes.length > 0) io.out("");
  for (const note of answer.notes) io.out(`Note: ${note}`);
}

export async function run(args: string[], io: Output): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: {
        json: { type: "boolean", default: false },
        wasm: { type: "string" },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    io.err((error as Error).message);
    return 1;
  }
  const { values, positionals } = parsed;
  const [command, ...rest] = positionals;
  if (values.help) {
    io.out(USAGE);
    return 0;
  }
  const contract = values.wasm === undefined ? rest.shift() : undefined;
  const type = rest.shift();
  const wellFormed =
    (command === "types" || command === "reach") &&
    (values.wasm !== undefined || contract !== undefined) &&
    (command === "reach") === (type !== undefined) &&
    rest.length === 0;
  if (!wellFormed) {
    io.err(USAGE);
    return 1;
  }

  let loaded;
  try {
    loaded = await load(contract, values.wasm);
  } catch (error) {
    if (!(error instanceof ReadError || error instanceof UnreadableInterface)) {
      io.err((error as Error).message);
      return 1;
    }
    const code = error instanceof ReadError ? error.reason : "unsupported";
    if (values.json) {
      const problems = [{ code, message: error.message }];
      io.out(
        JSON.stringify(
          { tool: "type-tray", verdict: "cannot_verify", complete: false, problems },
          null,
          2,
        ),
      );
    } else {
      io.out(`CANNOT VERIFY: ${error.message}`);
    }
    return code === "invalid_id" ? 1 : 2;
  }
  const { source, spec } = loaded;

  if (type === undefined) {
    const types = typeList(spec);
    if (values.json) {
      const functions = spec.functions.map(signatureText);
      io.out(JSON.stringify({ tool: "type-tray", source, types, functions }, null, 2));
    } else {
      io.out(sourceLine(source));
      for (const entry of types) io.out(`  ${entry.name}  [${entry.category}]`);
      if (types.length === 0) io.out("  No custom types are declared.");
    }
    return 0;
  }

  const answer = reach(spec, type);
  if (values.json) {
    io.out(JSON.stringify(reachReport(source, spec, answer), null, 2));
  } else {
    io.out(sourceLine(source));
    printReach(spec, answer, io);
  }
  return answer.verdict === "complete" ? 0 : 2;
}
