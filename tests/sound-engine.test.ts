import { describe, expect, it, vi } from "vitest";
import { SoundEngine } from "../src/engines/audio/SoundEngine";
import type { AudioOutput } from "../src/engines/audio/AudioOutput";
import type { NoiseColor } from "../src/audio/noise";

function createOutput(): AudioOutput & { started: NoiseColor[]; stopped: NoiseColor[]; master: number; muted: boolean } {
  const output = {
    started: [] as NoiseColor[],
    stopped: [] as NoiseColor[],
    master: 0,
    muted: false,
    startLayer: vi.fn(async (id: NoiseColor) => { output.started.push(id); }),
    setLayerGain: vi.fn(),
    stopLayer: vi.fn((id: NoiseColor) => { output.stopped.push(id); }),
    stopAll: vi.fn(),
    setMasterGain: vi.fn((value: number) => { output.master = value; }),
    setMuted: vi.fn((value: boolean) => { output.muted = value; }),
    resume: vi.fn(async () => {}),
    suspend: vi.fn(async () => {}),
    dispose: vi.fn(async () => {})
  };
  return output;
}

describe("SoundEngine", () => {
  it("starts a layer once and exposes a snapshot", async () => {
    const output = createOutput();
    const engine = new SoundEngine(output, 8000, () => new Float32Array(32));
    await engine.start("pink");
    await engine.start("pink");
    expect(output.startLayer).toHaveBeenCalledTimes(1);
    expect(engine.snapshot.activeLayers).toEqual(["pink"]);
  });

  it("clamps master and per-layer gains and supports mute", () => {
    const output = createOutput();
    const engine = new SoundEngine(output, 8000, () => new Float32Array(32));
    engine.setMasterGain(2);
    engine.setLayerGain("white", -1);
    engine.setMuted(true);
    expect(output.master).toBe(0.7);
    expect(output.setLayerGain).toHaveBeenCalledWith("white", 0);
    expect(output.muted).toBe(true);
  });

  it("cancels a layer start that is stopped while the output is preparing", async () => {
    const output = createOutput();
    let finishStart!: () => void;
    output.startLayer = vi.fn(() => new Promise<void>(resolve => { finishStart = resolve; }));
    const engine = new SoundEngine(output, 8000, () => new Float32Array(32));
    const starting = engine.start("brown");
    engine.stop("brown");
    finishStart();
    await starting;
    expect(output.stopLayer).toHaveBeenCalledWith("brown", 0.02);
    expect(engine.snapshot.activeLayers).toEqual([]);
  });

  it("disposes once and rejects later commands", async () => {
    const output = createOutput();
    const engine = new SoundEngine(output, 8000, () => new Float32Array(32));
    await engine.dispose();
    await engine.dispose();
    expect(output.dispose).toHaveBeenCalledTimes(1);
    await expect(engine.start("white")).rejects.toThrow("disposed");
  });

  it("rejects invalid sample rates", () => {
    expect(() => new SoundEngine(createOutput(), 1000)).toThrow(RangeError);
  });
});
