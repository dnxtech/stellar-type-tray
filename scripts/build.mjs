// Bundles the web app, the command line, the deploy script and the tests.
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { build } from "esbuild";

const root = new URL("..", import.meta.url);
process.chdir(root.pathname);

await rm("dist", { recursive: true, force: true });
await mkdir("dist/web", { recursive: true });

await build({
  entryPoints: ["src/web/main.ts"],
  outfile: "dist/web/main.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  sourcemap: true,
  logLevel: "warning",
});
await cp("src/web/index.html", "dist/web/index.html");
await cp("src/web/styles.css", "dist/web/styles.css");

/** Lists the TypeScript files directly inside a folder. */
async function sources(folder) {
  const names = await readdir(folder).catch(() => []);
  return names.filter((name) => name.endsWith(".ts")).map((name) => `${folder}/${name}`);
}

await build({
  entryPoints: [
    "src/cli/cli.ts",
    "scripts/deploy.ts",
    "scripts/crosscheck.ts",
    ...(await sources("test")),
    ...(await sources("test/browser")),
    ...(await sources("test/live")),
  ],
  outdir: "dist",
  outbase: ".",
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  packages: "external",
  logLevel: "warning",
});
