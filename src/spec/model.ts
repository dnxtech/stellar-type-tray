/** A declared interface, decoded from a contract's `contractspecv0` section. */

/** A type as written in a signature or inside another definition. */
export type TypeRef =
  | { kind: "scalar"; name: string }
  | { kind: "val" }
  | { kind: "error" }
  | { kind: "option"; value: TypeRef }
  | { kind: "result"; ok: TypeRef; err: TypeRef }
  | { kind: "vec"; item: TypeRef }
  | { kind: "map"; key: TypeRef; value: TypeRef }
  | { kind: "tuple"; items: TypeRef[] }
  | { kind: "named"; name: string };

export type Category = "struct" | "tuple struct" | "union" | "enum" | "error enum";

/** One place inside a definition that holds another type. */
export interface Member {
  /** How a path reads when it goes through this member. */
  step: string;
  type: TypeRef;
}

export interface Definition {
  name: string;
  category: Category;
  members: Member[];
  /** Case or field names, for display. */
  outline: string[];
}

export interface Param {
  name: string;
  type: TypeRef;
}

export interface FunctionSignature {
  name: string;
  inputs: Param[];
  outputs: TypeRef[];
}

export interface ContractInterface {
  functions: FunctionSignature[];
  /** Every definition by name. More than one entry means they disagree. */
  definitions: Map<string, Definition[]>;
  /** How many byte-identical repeats of a definition were folded together. */
  repeats: number;
}
