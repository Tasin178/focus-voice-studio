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
  page.on("requestfailed", request => errors.push("request failed: " + request.url() + " " + request.failure()?.errorText));
  await page.route(/^https?:\/\//, route => route.abort());
  await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
  await page.getByRole("button", { name: "Run WASM preview" }).click();
  await page.waitForTimeout(2500);
  const chips = await page.locator(".te-chip").allInnerTexts();
  const alerts = await page.locator('[role="alert"]').allInnerTexts();
  const status = chips.join(" | ");
  if (!status.includes("WASM graph live")) {
    throw new Error("Offline standalone did not start the multi-layer graph. Status: " + status +
      "; alerts: " + alerts.join(" | ") + "; browser errors: " + errors.join(" | "));
  }
  if (!/2 layers · RMS 0\.(?!0000)\d+/.test(status) && !/2 layers · RMS [1-9]/.test(status)) {
    throw new Error("Graph reported no measurable audio output: " + status);
  }
  if (errors.some(error => !error.includes("net::ERR_FAILED"))) throw new Error("Browser errors: " + errors.join(" | "));
  console.log("PASS offline file:// standalone; two WASM graph layers rendered measurable audio; " + status);
} finally {
  await browser.close();
}
