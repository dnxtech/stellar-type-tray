import { checkCreation } from "../chain/creation.js";
import { DEPLOYMENT } from "../chain/deployment.js";
import { ReadError, readContract, STALE_AFTER_MS } from "../chain/read.js";
import { EXPERIMENTS } from "../spec/experiment.js";
import { reach } from "../spec/reach.js";
import { reachReport } from "../spec/report.js";
import { colophonView, recordedDeployment } from "./colophon.js";
import { button, byId, el } from "./dom.js";
import { formeView } from "./forme.js";
import { shownInterface, type State } from "./state.js";
import { trayView } from "./tray.js";

const query = new URLSearchParams(location.search);
const state: State = {
  current: {
    status: "reading",
    contractId: query.get("contract") ?? DEPLOYMENT.teaching.contractId,
  },
  selected: query.get("type"),
  experiment: null,
  filter: "",
  creation: null,
};
const input = byId("contract-id") as HTMLInputElement;
let latestRead = 0;
let staleTimer: ReturnType<typeof setTimeout> | undefined;

function remember(): void {
  const params = new URLSearchParams({ contract: state.current.contractId });
  if (state.selected) params.set("type", state.selected);
  history.replaceState(null, "", `?${params}`);
}

async function read(contractId: string): Promise<void> {
  const turn = ++latestRead;
  clearTimeout(staleTimer);
  state.current = { status: "reading", contractId };
  state.experiment = null;
  state.creation = null;
  input.value = contractId;
  remember();
  render();
  try {
    const result = await readContract(contractId);
    if (turn !== latestRead) return;
    state.current = { status: "read", contractId, read: result };
    staleTimer = setTimeout(render, STALE_AFTER_MS + 100);
  } catch (error) {
    if (turn !== latestRead) return;
    const message = error instanceof ReadError ? error.message : "The contract could not be read.";
    state.current = { status: "failed", contractId, message };
  }
  render();
  const record = recordedDeployment(contractId);
  if (record) {
    const creation = await checkCreation(record);
    if (turn !== latestRead) return;
    state.creation = creation;
    render();
  }
}

function select(name: string): void {
  state.selected = name;
  remember();
  render();
}

function statusText(): [string, string] {
  if (state.current.status === "reading") return ["reading", "Reading Testnet…"];
  if (state.current.status === "failed") return ["failed", "Cannot verify"];
  const shown = shownInterface(state);
  if (shown?.freshness === "local test") return ["local", "Local test, not Testnet evidence"];
  if (shown?.freshness === "stale") return ["stale", "Stale read"];
  return ["live", `Live at ledger ${state.current.read.ledger}`];
}

function experimentsView(): HTMLElement[] {
  const isTeaching =
    state.current.status === "read" && state.current.contractId === DEPLOYMENT.teaching.contractId;
  byId("local-test").hidden = !isTeaching;
  if (!isTeaching) return [];
  return [{ id: null, label: "As published" }, ...EXPERIMENTS].map((item) =>
    button(
      item.label,
      () => {
        state.experiment = item.id;
        state.selected ??= "Lane";
        render();
      },
      { "aria-pressed": String(state.experiment === item.id) },
    ),
  );
}

function exportReport(): void {
  if (state.current.status !== "read" || !state.selected) return;
  const shown = shownInterface(state);
  if (shown?.freshness !== "live") return;
  const { read: live } = state.current;
  const report = reachReport(
    {
      kind: "testnet",
      contractId: live.contractId,
      wasmHash: live.wasmHash,
      ledger: live.ledger,
      readAt: new Date(live.readAt).toISOString(),
    },
    shown.spec,
    reach(shown.spec, state.selected),
  );
  const blob = new Blob([`${JSON.stringify(report, null, 2)}\n`], { type: "application/json" });
  const anchor = el("a", { download: `type-tray-${state.selected}.json` });
  anchor.href = URL.createObjectURL(blob);
  anchor.click();
  URL.revokeObjectURL(anchor.href);
}

function render(): void {
  const [kind, text] = statusText();
  const status = byId("status");
  status.textContent = text;
  status.dataset.state = kind;
  document.body.dataset.state = kind;

  const shown = shownInterface(state);
  const answer = shown && state.selected ? reach(shown.spec, state.selected) : null;
  byId("tray").replaceChildren(
    shown
      ? trayView(shown.spec, state.selected, state.filter, select)
      : el("p", { class: "empty" }, "Nothing to show."),
  );
  let forme: HTMLElement[];
  if (shown) {
    forme = formeView(shown, answer);
  } else if (state.current.status === "failed") {
    forme = [
      el(
        "div",
        { class: "verdict cannot", "data-verdict": "cannot_verify" },
        el("strong", {}, "Cannot verify. "),
        state.current.message,
      ),
    ];
  } else {
    forme = [el("p", { class: "prompt" }, "Reading the published interface…")];
  }
  byId("forme").replaceChildren(...forme);
  byId("colophon").replaceChildren(
    state.current.status === "read"
      ? colophonView(state.current.read, state.creation)
      : el("p", { class: "empty" }, "No live read, so no evidence to show."),
  );
  byId("experiments").replaceChildren(...experimentsView());
  (byId("export") as HTMLButtonElement).disabled = !(answer && shown?.freshness === "live");
}

byId("source").addEventListener("submit", (event) => {
  event.preventDefault();
  state.selected = null;
  void read(input.value.trim());
});
byId("example-teaching").addEventListener("click", () => {
  state.selected = null;
  void read(DEPLOYMENT.teaching.contractId);
});
byId("example-shapes").addEventListener("click", () => {
  state.selected = null;
  void read(DEPLOYMENT.shapes.contractId);
});
byId("filter").addEventListener("input", (event) => {
  state.filter = (event.target as HTMLInputElement).value;
  render();
});
byId("export").addEventListener("click", exportReport);
setInterval(() => {
  const age = document.getElementById("age");
  if (age && state.current.status === "read") {
    age.textContent = `${Math.round((Date.now() - state.current.read.readAt) / 1000)} s ago`;
  }
}, 1000);

void read(state.current.contractId);
