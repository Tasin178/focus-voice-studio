import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const file = resolve("dist-t-engine/t-engine.html");
const browser = await chromium.launch({ headless: true, args: ["--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.route(/^https?:\/\//, route => route.abort());
  await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
  await page.getByRole("button", { name: "Run WASM preview" }).click();
  await page.locator(".te-chip").filter({ hasText: "WASM graph live" }).waitFor({ timeout: 15000 });
  const status = await page.locator(".te-chip").innerText();
  if (!/2 layers · RMS 0\.(?!0000)\d+/.test(status) && !/2 layers · RMS [1-9]/.test(status)) {
    throw new Error("Offline standalone did not report measurable multi-layer output: " + status);
  }
  if (errors.length) throw new Error("Browser errors: " + errors.join(" | "));
  console.log("PASS offline file:// standalone; two WASM graph layers rendered audible samples; " + status);
} finally {
  await browser.close();
}
