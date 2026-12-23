// Serves the built web app on this machine only.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const PORT = Number(process.env.PORT ?? 4302);
const ROOT = new URL("../dist/web/", import.meta.url);
const FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/main.js": ["main.js", "text/javascript; charset=utf-8"],
  "/main.js.map": ["main.js.map", "application/json"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
};

createServer(async (request, response) => {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  const file = FILES[path];
  if (!file) {
    response.writeHead(404).end("Not found");
    return;
  }
  response.writeHead(200, { "content-type": file[1], "cache-control": "no-store" });
  response.end(await readFile(new URL(file[0], ROOT)));
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Type Tray is at http://localhost:${PORT}`);
});
