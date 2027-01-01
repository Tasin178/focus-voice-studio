import { describe, expect, it } from "vitest";

describe("WASM AudioWorklet adapter packaging contract", () => {
  it("keeps the worklet processor registration name stable", async () => {
    const fs = await import("node:fs");
    const source = fs.readFileSync(new URL("./T_EngineWorklet.js", import.meta.url), "utf8");
    expect(source).toContain('registerProcessor("t-engine-wasm"');
    expect(source).toContain("t_engine_process");
  });
});
