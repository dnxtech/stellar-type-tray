/** The tray: one compartment for each type the interface declares. */
import type { ContractInterface } from "../spec/model.js";
import { button, el } from "./dom.js";

export function trayView(
  spec: ContractInterface,
  selected: string | null,
  filter: string,
  onSelect: (name: string) => void,
): HTMLElement {
  const names = [...spec.definitions.keys()]
    .filter((name) => name.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => a.localeCompare(b));
  if (names.length === 0) {
    return el("p", { class: "empty" }, filter ? "No type matches." : "No custom types declared.");
  }
  return el(
    "ul",
    { class: "compartments" },
    ...names.map((name) => {
      const definitions = spec.definitions.get(name) ?? [];
      const definition = definitions[0];
      const kind =
        definitions.length > 1 ? "conflicting definitions" : (definition?.category ?? "");
      const sort = button("", () => onSelect(name), {
        class: "sort",
        "aria-pressed": String(name === selected),
        "data-type": name,
      });
      sort.append(
        el("span", { class: "sort-name" }, name),
        el("span", { class: "sort-kind" }, kind),
        el("span", { class: "sort-outline" }, definition?.outline.join(" · ") ?? ""),
      );
      return el("li", {}, sort);
    }),
  );
}
