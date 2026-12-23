/** Drives the built page in the installed Google Chrome, with Testnet faked. */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import { ledgerAnswer, recording, type Recording } from "../support.js";

const PORT = 4398;
const APP = `http://localhost:${PORT}/`;
let server: ChildProcess;
let browser: Browser;
let data: Recording;

before(async () => {
  data = await recording();
  server = spawn("node", ["scripts/serve.mjs"], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((ready) => server.stdout!.once("data", ready));
  browser = await chromium.launch({ channel: "chrome" });
});

after(async () => {
  await browser?.close();
  server?.kill();
});

async function open(query = "", rpcUp = true): Promise<Page> {
  const page = await browser.newPage();
  const creation = JSON.parse(await readFile("fixtures/creation.json", "utf8"));
  await page.clock.install();
  await page.route("https://soroban-testnet.stellar.org/**", (route) =>
    rpcUp
      ? route.fulfill({ json: ledgerAnswer(data, route.request().postData()!) })
      : route.fulfill({ status: 503, body: "" }),
  );
  await page.route("https://horizon-testnet.stellar.org/**", (route) =>
    route.fulfill({ json: creation.transaction }),
  );
  await page.goto(APP + query);
  return page;
}

const chains = (page: Page) => page.locator(".chain").allTextContents();
const status = (page: Page) => page.locator("#status").textContent();

test("selecting Lane lights the two paths and leaves status dark", async () => {
  const page = await open();
  await page.locator('[data-type="Lane"]').click();
  assert.deepEqual(await chains(page), [
    "label → job → lane",
    "preferred → result → optional value",
  ]);
  const dark = page.locator('[data-function="status"]');
  assert.match((await dark.textContent())!, /does not reach Lane/);
  assert.match((await status(page))!, /^Live at ledger/);
  await page.locator('[data-creation="confirmed"]').waitFor();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const report = JSON.parse(await readFile(await (await download).path(), "utf8"));
  assert.equal(report.complete, true);
  await page.close();
});

test("a failed read lights nothing", async () => {
  const page = await open("?type=Lane", false);
  await page.locator('[data-verdict="cannot_verify"]').waitFor();
  assert.deepEqual(await chains(page), []);
  assert.equal(await page.locator(".sort").count(), 0);
  await page.close();
});

test("a stale read puts the paths out until it is read again", async () => {
  const page = await open("?type=Lane");
  await page.locator(".chain").first().waitFor();
  await page.clock.fastForward("03:00");
  await page.locator('[data-verdict="stale"]').waitFor();
  assert.deepEqual(await chains(page), []);
  assert.ok(await page.getByRole("button", { name: "Export JSON" }).isDisabled());
  await page.getByRole("button", { name: "Read live" }).click();
  await page.locator('[data-type="Lane"]').click();
  assert.equal((await chains(page)).length, 2);
  await page.close();
});

test("the local test is labelled and cannot be exported", async () => {
  const page = await open("?type=Lane");
  await page.getByRole("button", { name: "Remove Job.lane" }).click();
  assert.deepEqual(await chains(page), ["preferred → result → optional value"]);
  assert.equal(await status(page), "Local test, not Testnet evidence");
  assert.ok(await page.getByRole("button", { name: "Export JSON" }).isDisabled());
  await page.getByRole("button", { name: "As published" }).click();
  assert.equal((await chains(page)).length, 2);
  await page.close();
});

test("any contract ID can be entered, on a narrow screen too", async () => {
  const page = await open();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByLabel("Testnet contract ID").fill(data.contracts.shapes);
  await page.getByRole("button", { name: "Read live" }).click();
  await page.locator('[data-type="Ink"]').click();
  assert.equal((await chains(page)).length, 23);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  assert.ok(overflow <= 0, `page scrolls sideways by ${overflow}px`);
  await page.close();
});
