import { describe, expect, it } from "vitest";

describe("WASM AudioWorklet adapter packaging contract", () => {
  it("keeps the worklet processor registration name stable", async () => {
    const fs = await import("node:fs");
    const source = fs.readFileSync(new URL("./T_EngineWorklet.js", import.meta.url), "utf8");
    expect(source).toContain('registerProcessor("t-engine-wasm"');
    expect(source).toContain("t_engine_process_multi");
    expect(source).toContain("t_engine_create_graph");
    expect(source).toContain("t_engine_schedule");
  });
});

describe("WASM graph host contract", () => {
  it("passes graph descriptors and embedded WASM bytes into the worklet", async () => {
    const fs = await import("node:fs");
    const worklet = fs.readFileSync(new URL("./T_EngineWorklet.js", import.meta.url), "utf8");
    const adapter = fs.readFileSync(new URL("./WasmAudioWorkletAdapter.ts", import.meta.url), "utf8");
    expect(worklet).toContain("t_engine_create_graph");
    expect(worklet).toContain("t_engine_process_multi");
    expect(worklet).toContain("t_engine_schedule");
    expect(worklet).not.toContain("fetch(wasmUrl)");
    expect(adapter).toContain("processorOptions:{wasmBytes,graph}");
  });
});
