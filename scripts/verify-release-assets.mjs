import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const directory = resolve(process.argv[2] ?? "release-assets");
const expected = new Map([
  [".apk", "focus-voice-studio.apk"],
  [".exe", "focus-voice-studio.exe"],
  [".html", "focus-voice-studio.html"]
]);

const entries = await readdir(directory, { withFileTypes: true });
const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
const expectedNames = [...expected.values()].sort();
const actualNames = [...files].sort();

if (actualNames.length !== expectedNames.length ||
    actualNames.some((name, index) => name !== expectedNames[index])) {
  throw new Error(
    `Release must contain exactly these three project assets: ${expectedNames.join(", ")}; found: ${actualNames.join(", ")}`
  );
}

for (const [extension, requiredName] of expected) {
  const matches = files.filter((file) => extname(file).toLowerCase() === extension);
  if (matches.length !== 1 || matches[0] !== requiredName) {
    throw new Error(
      `Release must contain exactly one ${extension} asset named ${requiredName}; found: ${matches.join(", ") || "none"}`
    );
  }

  const metadata = await stat(join(directory, requiredName));
  if (metadata.size === 0) {
    throw new Error(`Release asset is empty: ${requiredName}`);
  }
}

const standaloneHtml = await readFile(join(directory, "focus-voice-studio.html"), "utf8");
if (!/^\s*<!doctype html>/i.test(standaloneHtml)) {
  throw new Error("Standalone HTML must begin with a DOCTYPE declaration.");
}
if (/\b(?:src|href)=["']https?:\/\//i.test(standaloneHtml)) {
  throw new Error("Standalone HTML contains a remote asset reference.");
}

console.log("Release asset contract passed:");
for (const name of expectedNames) {
  const { size } = await stat(join(directory, name));
  console.log(`- ${name} (${size} bytes)`);
}
