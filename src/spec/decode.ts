import { ScSpecEntry, decodeStream } from "@stellar/stellar-sdk/xdr";
import type { ScSpecTypeDef, ScSpecUdtUnionCaseV0, XdrString } from "@stellar/stellar-sdk/xdr";
import type { ContractInterface, Definition, Member, TypeRef } from "./model.js";

export const SPEC_SECTION = "contractspecv0";

/** The interface cannot be read well enough to answer any question about it. */
export class UnreadableInterface extends Error {
  override name = "UnreadableInterface";
}

/** Reads the interface a Wasm module publishes. Never runs the module. */
export async function interfaceFromWasm(wasm: Uint8Array): Promise<ContractInterface> {
  let sections: ArrayBuffer[];
  try {
    const module = await WebAssembly.compile(new Uint8Array(wasm));
    sections = WebAssembly.Module.customSections(module, SPEC_SECTION);
  } catch {
    throw new UnreadableInterface("The contract code is not a readable Wasm module.");
  }
  if (sections.length === 0) {
    throw new UnreadableInterface(`The Wasm publishes no ${SPEC_SECTION} section.`);
  }
  return interfaceFromEntries(
    sections.flatMap((section) => decodeEntries(new Uint8Array(section))),
  );
}

function decodeEntries(bytes: Uint8Array): ScSpecEntry[] {
  try {
    return decodeStream(ScSpecEntry, bytes);
  } catch {
    throw new UnreadableInterface(
      "The interface section holds something this version cannot decode.",
    );
  }
}

/** Builds the interface model from decoded spec entries. */
export function interfaceFromEntries(entries: ScSpecEntry[]): ContractInterface {
  const result: ContractInterface = { functions: [], definitions: new Map(), repeats: 0 };
  for (const entry of entries) {
    switch (entry.type) {
      case "scSpecEntryFunctionV0": {
        const fn = entry.functionV0;
        result.functions.push({
          name: text(fn.name),
          inputs: fn.inputs.map((input) => ({
            name: text(input.name),
            type: typeRef(input.type),
          })),
          outputs: fn.outputs.map(typeRef),
        });
        break;
      }
      case "scSpecEntryUdtStructV0": {
        const struct = entry.udtStructV0;
        const names = struct.fields.map((field) => text(field.name));
        const positional = names.length > 0 && names.every((name, i) => name === String(i));
        addDefinition(result, {
          name: text(struct.name),
          category: positional ? "tuple struct" : "struct",
          members: struct.fields.map((field, i) => ({
            step: positional ? `field ${i}` : text(field.name),
            type: typeRef(field.type),
          })),
          outline: names,
        });
        break;
      }
      case "scSpecEntryUdtUnionV0": {
        const union = entry.udtUnionV0;
        addDefinition(result, {
          name: text(union.name),
          category: "union",
          members: union.cases.flatMap(caseMembers),
          outline: union.cases.map(caseOutline),
        });
        break;
      }
      case "scSpecEntryUdtEnumV0":
      case "scSpecEntryUdtErrorEnumV0": {
        const isError = entry.type === "scSpecEntryUdtErrorEnumV0";
        const value = isError ? entry.udtErrorEnumV0 : entry.udtEnumV0;
        addDefinition(result, {
          name: text(value.name),
          category: isError ? "error enum" : "enum",
          members: [],
          outline: value.cases.map((c) => `${text(c.name)} = ${c.value}`),
        });
        break;
      }
      case "scSpecEntryEventV0":
        // Events are not function inputs or results.
        break;
      default:
        throw new UnreadableInterface("The interface holds an unknown kind of entry.");
    }
  }
  return result;
}

function addDefinition(target: ContractInterface, definition: Definition): void {
  const known = target.definitions.get(definition.name);
  if (!known) {
    target.definitions.set(definition.name, [definition]);
  } else if (known.some((other) => JSON.stringify(other) === JSON.stringify(definition))) {
    target.repeats += 1;
  } else {
    known.push(definition);
  }
}

function caseMembers(unionCase: ScSpecUdtUnionCaseV0): Member[] {
  if (unionCase.type !== "scSpecUdtUnionCaseTupleV0") return [];
  const { name, type } = unionCase.tupleCase;
  return type.map((item, i) => ({
    step: type.length === 1 ? `case ${text(name)}` : `case ${text(name)}, value ${i}`,
    type: typeRef(item),
  }));
}

function caseOutline(unionCase: ScSpecUdtUnionCaseV0): string {
  return unionCase.type === "scSpecUdtUnionCaseTupleV0"
    ? `${text(unionCase.tupleCase.name)}(…)`
    : text(unionCase.voidCase.name);
}

const SCALARS: Partial<Record<ScSpecTypeDef["type"], string>> = {
  scSpecTypeBool: "bool",
  scSpecTypeVoid: "void",
  scSpecTypeU32: "u32",
  scSpecTypeI32: "i32",
  scSpecTypeU64: "u64",
  scSpecTypeI64: "i64",
  scSpecTypeTimepoint: "timepoint",
  scSpecTypeDuration: "duration",
  scSpecTypeU128: "u128",
  scSpecTypeI128: "i128",
  scSpecTypeU256: "u256",
  scSpecTypeI256: "i256",
  scSpecTypeBytes: "bytes",
  scSpecTypeString: "string",
  scSpecTypeSymbol: "symbol",
  scSpecTypeAddress: "address",
  scSpecTypeMuxedAddress: "muxed address",
};

function typeRef(def: ScSpecTypeDef): TypeRef {
  switch (def.type) {
    case "scSpecTypeVal":
      return { kind: "val" };
    case "scSpecTypeError":
      return { kind: "error" };
    case "scSpecTypeOption":
      return { kind: "option", value: typeRef(def.option.valueType) };
    case "scSpecTypeResult":
      return { kind: "result", ok: typeRef(def.result.okType), err: typeRef(def.result.errorType) };
    case "scSpecTypeVec":
      return { kind: "vec", item: typeRef(def.vec.elementType) };
    case "scSpecTypeMap":
      return { kind: "map", key: typeRef(def.map.keyType), value: typeRef(def.map.valueType) };
    case "scSpecTypeTuple":
      return { kind: "tuple", items: def.tuple.valueTypes.map(typeRef) };
    case "scSpecTypeBytesN":
      return { kind: "scalar", name: `bytes<${def.bytesN.n}>` };
    case "scSpecTypeUdt":
      return { kind: "named", name: text(def.udt.name) };
    default: {
      const name = SCALARS[def.type];
      if (!name) throw new UnreadableInterface("The interface uses an unknown type.");
      return { kind: "scalar", name };
    }
  }
}

function text(value: XdrString): string {
  try {
    return value.toStringStrict();
  } catch {
    throw new UnreadableInterface("A name in the interface is not valid text.");
  }
}
