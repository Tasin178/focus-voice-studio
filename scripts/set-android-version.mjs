import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(packageJson.version ?? "");
if (!match) throw new Error("package.json must contain a supported semantic version.");

const major = Number(match[1]);
const minor = Number(match[2]);
const patch = Number(match[3]);
const prerelease = match[4] ?? "";
let stage = 9_999;
if (prerelease) {
  const phase = /^(alpha|beta|rc)(?:\.(\d+))?$/i.exec(prerelease);
  if (!phase) throw new Error("Android version mapping supports alpha.N, beta.N, rc.N, or stable versions.");
  const phaseCode = { alpha: 1, beta: 2, rc: 3 }[phase[1].toLowerCase()];
  const sequence = Math.min(999, Number(phase[2] ?? "0"));
  stage = phaseCode * 1_000 + sequence;
}

const versionCode = major * 100_000_000 + minor * 1_000_000 + patch * 10_000 + stage;
if (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2_100_000_000) {
  throw new Error("Calculated Android versionCode is outside the supported range.");
}

const candidates = [
  join(root, "android", "app", "build.gradle"),
  join(root, "android", "app", "build.gradle.kts")
];
const gradlePath = candidates.find(existsSync);
if (!gradlePath) throw new Error("Could not find generated android/app Gradle build file.");

let gradle = await readFile(gradlePath, "utf8");
const codePattern = /versionCode\s*(?:=\s*)?\d+/;
const namePattern = /versionName\s*(?:=\s*)?["\'][^"\']+["\']/;
if (!codePattern.test(gradle) || !namePattern.test(gradle)) {
  throw new Error("Could not locate versionCode/versionName in the generated Android Gradle file.");
}
gradle = gradle.replace(codePattern, match => "versionCode" + (match.includes("=") ? " = " : " ") + versionCode);
gradle = gradle.replace(namePattern, match => "versionName" + (match.includes("=") ? " = " : " ") + JSON.stringify(packageJson.version));
await writeFile(gradlePath, gradle, "utf8");
console.log("Android package version set to " + packageJson.version + " (" + versionCode + ").");
