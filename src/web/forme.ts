/** The forme: every declared function, with the paths to the chosen type set out. */
import { pathLabels, signatureText } from "../spec/describe.js";
import type { ContractInterface, FunctionSignature } from "../spec/model.js";
import type { Path, Reach } from "../spec/reach.js";
import { el } from "./dom.js";
import type { Shown } from "./state.js";

function pathView(path: Path, type: string): HTMLElement {
  const slugs = pathLabels(path).flatMap((label, i) => [
    i > 0 ? el("span", { class: "joint" }, " → ") : null,
    el("span", { class: i === 0 ? "slug slug-function" : "slug" }, label),
  ]);
  return el(
    "li",
    { class: "path", "data-direction": path.direction },
    el("span", { class: "direction" }, path.direction),
    el("span", { class: "chain" }, ...slugs),
    el("span", { class: "arrives" }, `: ${type}`),
    path.recursive.length > 0 &&
      el(
        "small",
        { class: "recursion" },
        `${path.recursive.join(" and ")} ${path.recursive.length > 1 ? "contain each other or themselves" : "can contain itself"}, so this also repeats deeper down.`,
      ),
  );
}

function functionView(fn: FunctionSignature, answer: Reach | null, lit: boolean): HTMLElement {
  const paths = lit ? (answer?.paths.filter((path) => path.function === fn.name) ?? []) : [];
  let note = "";
  if (answer && lit && paths.length === 0) {
    note =
      answer.verdict === "complete"
        ? `does not reach ${answer.type}`
        : `no path to ${answer.type} found, but this cannot be verified`;
  }
  return el(
    "article",
    { class: paths.length > 0 ? "function lit" : "function", "data-function": fn.name },
    el("code", { class: "signature" }, signatureText(fn)),
    note && el("p", { class: "dark-note" }, note),
    paths.length > 0 &&
      el("ul", { class: "paths" }, ...paths.map((path) => pathView(path, answer!.type))),
  );
}

function verdictView(answer: Reach, spec: ContractInterface, shown: Shown): HTMLElement {
  if (shown.freshness === "stale") {
    return el(
      "div",
      { class: "verdict stale", "data-verdict": "stale" },
      el("strong", {}, "Read is stale. "),
      "Paths are not lit. Read the contract again.",
    );
  }
  const reaching = new Set(answer.paths.map((path) => path.function)).size;
  const complete = answer.verdict === "complete";
  const summary = `${answer.paths.length} path(s) in ${reaching} of ${spec.functions.length} function(s).`;
  return el(
    "div",
    { class: `verdict ${complete ? "complete" : "cannot"}`, "data-verdict": answer.verdict },
    el("strong", {}, complete ? "Complete. " : "Cannot verify. "),
    complete ? summary : `The list below may be missing paths. Confirmed so far: ${summary}`,
    !complete &&
      el("ul", {}, ...answer.problems.map((problem) => el("li", {}, problem.message))),
    ...answer.notes.map((note) => el("p", { class: "note" }, note)),
  );
}

export function formeView(shown: Shown, answer: Reach | null): HTMLElement[] {
  const { spec } = shown;
  const lit = shown.freshness !== "stale";
  const header = answer
    ? verdictView(answer, spec, shown)
    : el(
        "p",
        { class: "prompt" },
        `${spec.functions.length} declared function(s). Pick a type from the tray to see where it is carried.`,
      );
  // Functions that reach the type come first; large contracts stay readable.
  const reaches = (fn: FunctionSignature) =>
    answer?.paths.some((path) => path.function === fn.name) ? 0 : 1;
  const ordered = [...spec.functions].sort((a, b) => reaches(a) - reaches(b));
  return [header, ...ordered.map((fn) => functionView(fn, answer, lit))];
}
