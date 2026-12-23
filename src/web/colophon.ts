/** The colophon: where this interface came from, and how to check it. */
import type { CreationCheck } from "../chain/creation.js";
import { DEPLOYMENT } from "../chain/deployment.js";
import { TESTNET } from "../chain/network.js";
import type { LiveRead } from "../chain/read.js";
import { el, link } from "./dom.js";

function row(term: string, ...value: (Node | string)[]): HTMLElement[] {
  return [el("dt", {}, term), el("dd", {}, ...value)];
}

export function recordedDeployment(contractId: string) {
  return [DEPLOYMENT.teaching, DEPLOYMENT.shapes].find((item) => item.contractId === contractId);
}

function creationRows(contractId: string, check: CreationCheck | null): HTMLElement[] {
  const record = recordedDeployment(contractId);
  if (!record) return [];
  let status = "checking with Horizon…";
  if (check?.status === "confirmed") {
    status = `confirmed by Horizon: created this instance in ledger ${check.ledger}, ${check.createdAt}`;
  } else if (check) {
    status = `${check.status === "mismatch" ? "DOES NOT MATCH" : "not checked"}: ${check.reason}`;
  }
  return row(
    "Creation transaction",
    link(record.createTx, `${TESTNET.explorerUrl}/tx/${record.createTx}`),
    el("br"),
    el("span", { "data-creation": check?.status ?? "pending" }, status),
  );
}

export function colophonView(read: LiveRead, check: CreationCheck | null): HTMLElement {
  const age = Math.round((Date.now() - read.readAt) / 1000);
  const days = (until: number) => Math.floor(((until - read.ledger) * 5) / 86_400);
  return el(
    "dl",
    {},
    ...row(
      "Contract",
      link(read.contractId, `${TESTNET.explorerUrl}/contract/${read.contractId}`),
    ),
    ...row("Executable now (SHA-256 of the Wasm read)", read.wasmHash),
    ...row("Read at", `ledger ${read.ledger}, `, el("span", { id: "age" }, `${age} s ago`)),
    ...row(
      "Kept alive for about",
      `instance ${days(read.instanceLiveUntilLedger)} days, code ${days(read.codeLiveUntilLedger)} days`,
    ),
    ...creationRows(read.contractId, check),
  );
}
