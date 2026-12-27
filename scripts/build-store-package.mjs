import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { build } from "vite";

const root = path.join(import.meta.dirname, "..");
const source = path.join(root, "dist-ext", "vot-extension-chrome");
const target = path.join(root, "dist-ext", "store");
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

const EXCLUDED_SITES =
  /xvideos|xv-ru|xhamster|xhvid|spankbang|rule34|pornhub|eporner|watchporn|porntn|thisvid|bunkr|noodlemagazine|kodikplayer|redgifs|the-joi-database|learn-(?:staging|dev)\./u;
const isStoreSite = (match) =>
  !EXCLUDED_SITES.test(match) && !match.startsWith("*://*/");

await build({
  root,
  mode: "store",
  logLevel: "warn",
  configFile: path.join(root, "vite", "vite.config.ts"),
});

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, {
  recursive: true,
  filter: (file) => path.basename(file) !== "_metadata",
});
await cp(path.join(root, "store", "extension"), target, { recursive: true });
await cp(path.join(root, "img", "logo.svg"), path.join(target, "logo.svg"));
await cp(path.join(root, "LICENSE"), path.join(target, "LICENSE"));

const bundle = await readFile(
  path.join(root, "dist", "vot-store.user.js"),
  "utf8",
);
if (bundle.includes("msedgeservices.com/tts")) {
  throw new Error("The store package must not contain the Edge voices");
}
const content = bundle
  .replace(/^\/\/ ==UserScript==[\s\S]*?^\/\/ ==\/UserScript==\n/mu, "")
  .replace(/^[ \t]*\/\/(?:#region)? ?\S*node_modules\/.*\n/gmu, "")
  .replaceAll("[vot.js v", "[Live BE v");
await writeFile(path.join(target, "content.js"), content);

const manifest = await readJson(path.join(source, "manifest.json"));
const contentScripts = manifest.content_scripts.map((script, index) => ({
  id: `script-${index}`,
  matches: script.matches.filter(isStoreSite),
  excludeMatches: script.exclude_matches.filter(
    (match) => !match.startsWith("file:"),
  ),
  js: script.js,
  runAt: script.run_at,
  allFrames: script.all_frames,
  world: script.world ?? "ISOLATED",
}));
await writeFile(
  path.join(target, "content-scripts.js"),
  `export const CONTENT_SCRIPTS = ${JSON.stringify(contentScripts, null, 2)};\n`,
);

const siteHosts = contentScripts[0].matches.map((match) =>
  match.replace(/^([^:]+:\/\/[^/]+)\/.*$/u, "$1/*"),
);
delete manifest.content_scripts;
manifest.description =
  "Беларуская агучка відэа з лакальным голасам. Belarusian voice-over for videos, spoken by a voice model on your computer.";
manifest.permissions = [...manifest.permissions, "scripting", "storage"];
manifest.host_permissions = [
  ...new Set([
    ...manifest.host_permissions.filter(
      (host) => !host.includes("msedgeservices"),
    ),
    ...siteHosts,
  ]),
];
await writeFile(
  path.join(target, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);

const rules = await readJson(path.join(source, "rules.json"));
await writeFile(
  path.join(target, "rules.json"),
  `${JSON.stringify(
    rules.filter(
      (rule) => !rule.condition.urlFilter.includes("msedgeservices"),
    ),
    null,
    2,
  )}\n`,
);

const background = await readFile(path.join(source, "background.js"), "utf8");
await writeFile(
  path.join(target, "background.js"),
  `import "./consent.js";\n${background}`,
);

const zip = path.join(
  root,
  "dist-ext",
  `live-be-translation-${manifest.version}.zip`,
);
await rm(zip, { force: true });
if (process.platform === "win32") {
  execFileSync("tar", ["-a", "-c", "-f", zip, "-C", target, "."]);
} else {
  execFileSync("zip", ["-qr", zip, "."], { cwd: target });
}
console.log(`Store package is ready: ${zip}`);
