/** Plain-text renderings shared by the web app and the command line. */
import type { FunctionSignature, TypeRef } from "./model.js";
import type { Path } from "./reach.js";

export function typeText(type: TypeRef): string {
  switch (type.kind) {
    case "scalar":
    case "named":
      return type.name;
    case "val":
      return "val";
    case "error":
      return "error";
    case "option":
      return `option<${typeText(type.value)}>`;
    case "result":
      return `result<${typeText(type.ok)}, ${typeText(type.err)}>`;
    case "vec":
      return `vec<${typeText(type.item)}>`;
    case "map":
      return `map<${typeText(type.key)}, ${typeText(type.value)}>`;
    case "tuple":
      return `(${type.items.map(typeText).join(", ")})`;
  }
}

export function signatureText(fn: FunctionSignature): string {
  const inputs = fn.inputs.map((input) => `${input.name}: ${typeText(input.type)}`).join(", ");
  const outputs = fn.outputs.map(typeText).join(", ");
  return `${fn.name}(${inputs})${outputs ? ` -> ${outputs}` : ""}`;
}

/** The labels of a path, from the function down to the chosen type. */
export function pathLabels(path: Path): string[] {
  return [path.function, path.root, ...path.steps.map((step) => step.text)];
}

export function pathText(path: Path): string {
  return pathLabels(path).join(" → ");
}
