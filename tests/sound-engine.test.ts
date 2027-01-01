import { describe, expect, it, vi } from "vitest";
import { SoundEngine } from "../src/engines/audio/SoundEngine";
import { T_Engine } from "../src/engines/audio/T_Engine";
import type { AudioOutput } from "../src/engines/audio/AudioOutput";

function createOutput(): AudioOutput & {
  started: string[];
  stopped: string[];
  master: number;
  muted: boolean;
  pan: number;
  equalizer: { lowGainDb: number; midGainDb: number; highGainDb: number };
  compressor: { threshold: number; knee: number; ratio: number; attack: number; release: number };
  filter: { type: string; frequencyHz: number; resonanceQ: number };
  endedHandler: ((id: string) => void) | null;
} {
  const output = {
    started: [] as string[],
    stopped: [] as string[],
    master: 0,
    muted: false,
    pan: 0,
    equalizer: { lowGainDb: 0, midGainDb: 0, highGainDb: 0 },
    compressor: { threshold: -6, knee: 3, ratio: 12, attack: 0.003, release: 0.25 },
    filter: { type: "allpass", frequencyHz: 20_000, resonanceQ: 0.707 },
    endedHandler: null as ((id: string) => void) | null,
    startLayer: vi.fn(async (id: string) => { output.started.push(id); }),
    setLayerGain: vi.fn(),
    setLayerPan: vi.fn((_id: string, value: number) => { output.pan = value; }),
    setLayerFilter: vi.fn((_id: string, value: typeof output.filter) => { output.filter = value; }),
    clearLayerFilter: vi.fn(),
    setLayerEffects: vi.fn(),
    clearLayerEffects: vi.fn(),
    scheduleLayerGain: vi.fn(),
    scheduleLayerPan: vi.fn(),
    scheduleLayerGainLane: vi.fn(),
    scheduleLayerPanLane: vi.fn(),
    cancelLayerAutomation: vi.fn(),
    stopLayer: vi.fn((id: string) => { output.stopped.push(id); }),
    stopAll: vi.fn(),
    setMasterGain: vi.fn((value: number) => { output.master = value; }),
    setMuted: vi.fn((value: boolean) => { output.muted = value; }),
    setEqualizer: vi.fn((value: typeof output.equalizer) => { output.equalizer = value; }),
    setCompressor: vi.fn((value: typeof output.compressor) => { output.compressor = value; }),
    getDiagnostics: vi.fn(() => ({ state: "running" as const, activeLayers: output.started.length })),
    setLayerEndedHandler: vi.fn((handler: (id: string) => void) => { output.endedHandler = handler; }),
    resume: vi.fn(async () => {}),
    suspend: vi.fn(async () => {}),
    dispose: vi.fn(async () => {})
  };
  return output;
}

describe("SoundEngine compatibility API", () => {
  it("starts a noise layer once and exposes a snapshot", async () => {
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
    expect(output.setLayerGain).toHaveBeenCalledWith("white", 0, 0.04);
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

describe("T_Engine advanced reusable runtime", () => {
  it("plays caller-provided PCM under unrelated custom IDs with gain and pan", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000, masterGain: 0.4 });
    await engine.playSamples("ambient.rain", new Float32Array(64).fill(0.1), 8000, {
      gain: 0.65, pan: 0.4, fadeInSeconds: 0.2
    });
    expect(output.startLayer).toHaveBeenCalledWith("ambient.rain", expect.any(Float32Array), 8000, {
      gain: 0.65, pan: 0.4, fadeInSeconds: 0.2, loop: true
    });
    expect(engine.snapshot.activeLayers).toContain("ambient.rain");
  });

  it("exposes EQ, compressor, presets, per-layer controls and subscriptions", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000, maxMasterGain: 1 });
    const events: string[] = [];
    const unsubscribe = engine.subscribe(event => events.push(event.type));
    await engine.playSamples("synth.pad", new Float32Array(32).fill(0.2), 8000);
    engine.applyPreset({
      masterGain: 0.9,
      equalizer: { lowGainDb: 18, midGainDb: -3, highGainDb: 2 },
      compressor: { threshold: -12, ratio: 6 },
      layers: { "synth.pad": { gain: 0.5, pan: -0.75 } }
    });
    expect(output.master).toBe(0.9);
    expect(output.equalizer).toEqual({ lowGainDb: 12, midGainDb: -3, highGainDb: 2 });
    expect(output.compressor.threshold).toBe(-12);
    expect(output.pan).toBe(-0.75);
    expect(events).toContain("layer-started");
    expect(events).toContain("settings-changed");
    unsubscribe();
    await engine.dispose();
  });

  it("applies saved per-layer settings when a layer is started later", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000 });
    engine.setLayerGain("ambient.rain", 0.42);
    engine.setLayerPan("ambient.rain", -0.35);
    await engine.playSamples("ambient.rain", new Float32Array(32).fill(0.1), 8000);
    expect(output.startLayer).toHaveBeenCalledWith("ambient.rain", expect.any(Float32Array), 8000, {
      gain: 0.42, pan: -0.35, fadeInSeconds: 0.8, loop: true
    });
  });

  it("round-trips per-layer mute and solo state in versioned scenes", () => {
    const first = new T_Engine(createOutput(), { sampleRate: 8000 });
    first.setLayerGain("mix.pad", 0.6);
    first.setLayerMute("mix.pad", true);
    first.setSoloLayer("mix.pad");
    const second = new T_Engine(createOutput(), { sampleRate: 8000 });
    second.importPreset(first.exportPreset("Muted solo scene"));
    expect(second.mutedLayerIds).toContain("mix.pad");
    expect(second.soloedLayerId).toBe("mix.pad");
    expect(() => second.importPreset(JSON.stringify({
      version: 1,
      layers: {
        a: { soloed: true },
        b: { soloed: true }
      }
    }))).toThrow("only one layer");
  });

  it("survives repeated start, stop and remove cycles without retaining stale PCM", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000, maxLayers: 4, maxRetainedSamples: 4096 });
    const samples = new Float32Array(64).fill(0.05);
    for (let cycle = 0; cycle < 50; cycle++) {
      const id = "soak.layer." + cycle;
      await engine.playSamples(id, samples, 8000);
      expect(engine.snapshot.activeLayers).toContain(id);
      engine.removeLayer(id, 0);
      expect(engine.snapshot.activeLayers).not.toContain(id);
    }
    expect(engine.layerOrder).toEqual([]);
    expect(engine.retainedSampleCount).toBe(0);
    expect(output.startLayer).toHaveBeenCalledTimes(50);
    expect(output.stopLayer).toHaveBeenCalledTimes(50);
  });

  it("restores procedural source layers and reports external assets in scene imports", async () => {
    const first = new T_Engine(createOutput(), { sampleRate: 8000 });
    await first.playProceduralSource("procedural.pad", {
      type: "sine-oscillator", durationSeconds: 1, frequencyHz: 330,
      amplitude: 0.12, seed: 77
    });
    await first.playSamples("external.audio", new Float32Array(64).fill(0.1), 8000);
    first.registerExternalSource("external.audio", "field-recording.wav");
    const serialized = first.exportPreset("Portable scene");

    const output = createOutput();
    const restored = new T_Engine(output, { sampleRate: 8000 });
    const result = await restored.importScene(serialized);
    expect(result.restoredLayers).toEqual(["procedural.pad"]);
    expect(result.missingExternalAssets).toEqual(["field-recording.wav"]);
    expect(restored.snapshot.activeLayers).toContain("procedural.pad");
    expect(restored.snapshot.activeLayers).not.toContain("external.audio");
    expect(restored.createPreset().layers?.["external.audio"].source).toEqual({ kind: "external-audio", name: "field-recording.wav" });
    expect(restored.createPreset().layers?.["procedural.pad"].source?.kind).toBe("procedural");
    expect(output.startLayer).toHaveBeenCalledWith("procedural.pad", expect.any(Float32Array), 8000, {
      gain: 1, pan: 0, fadeInSeconds: 0.8, loop: true
    });
  });

  it("rejects unsupported procedural source descriptors before changing scene state", async () => {
    const engine = new T_Engine(createOutput(), { sampleRate: 8000 });
    const invalid = JSON.stringify({
      version: 1, masterGain: 0.4,
      layers: { bad: { source: { kind: "procedural", options: {
        type: "not-a-source", durationSeconds: 1, frequencyHz: 440
      } } } }
    });
    await expect(engine.importScene(invalid)).rejects.toThrow();
    expect(engine.snapshot.masterGain).toBe(0.22);
  });

  it("enforces layer-count and retained-PCM memory budgets", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000, maxLayers: 2, maxRetainedSamples: 64 });
    await engine.playSamples("a", new Float32Array(32).fill(0.1), 8000);
    await engine.playSamples("b", new Float32Array(32).fill(0.1), 8000);
    expect(engine.retainedSampleCount).toBe(64);
    await expect(engine.playSamples("c", new Float32Array(1).fill(0.1), 8000)).rejects.toThrow("layer limit");
    engine.removeLayer("a");
    expect(engine.retainedSampleCount).toBe(32);
    await engine.playSamples("c", new Float32Array(32).fill(0.1), 8000);
    expect(engine.retainedSampleCount).toBe(64);
    expect(() => new T_Engine(createOutput(), { maxLayers: 0 })).toThrow(RangeError);
  });

  it("stores real per-layer effect chains and includes them in scene exports", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000 });
    const effects = [
      { id: "delay", type: "delay" as const, timeSeconds: 0.32, feedback: 0.4, mix: 0.3 },
      { id: "chorus", type: "chorus" as const, rateHz: 0.8, depth: 0.006, delayMs: 16 },
      { id: "sat", type: "saturation" as const, amount: 0.25 }
    ];
    engine.setLayerEffects("synth.pad", effects);
    await engine.playSamples("synth.pad", new Float32Array(64).fill(0.1), 8000);
    expect(output.setLayerEffects).toHaveBeenLastCalledWith("synth.pad", effects);
    const exported = JSON.parse(engine.exportPreset()) as { layers: Record<string, { effects?: unknown[] }> };
    expect(exported.layers["synth.pad"].effects).toEqual(effects);
    expect(() => engine.setLayerEffects("bad", [
      { id: "delay", type: "delay", timeSeconds: 4, feedback: 0.2, mix: 0.5 }
    ])).toThrow(RangeError);
  });

  it("manages layers with mute, solo, duplicate, rename, reorder and removal", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000 });
    const samples = new Float32Array(64).fill(0.1);
    await engine.playSamples("layer.a", samples, 8000, { gain: 0.5, pan: -0.2 });
    await engine.duplicateLayer("layer.a", "layer.b");
    expect(engine.layerOrder).toEqual(["layer.a", "layer.b"]);

    engine.setLayerMute("layer.a", true);
    expect(output.setLayerGain).toHaveBeenLastCalledWith("layer.a", 0, 0.04);
    engine.setSoloLayer("layer.b");
    expect(output.setLayerGain).toHaveBeenLastCalledWith("layer.b", 0.5, 0.04);
    engine.moveLayer("layer.b", 0);
    expect(engine.layerOrder).toEqual(["layer.b", "layer.a"]);

    await engine.renameLayer("layer.b", "layer.renamed");
    expect(engine.layerOrder).toEqual(["layer.a", "layer.renamed"]);
    engine.removeLayer("layer.renamed");
    expect(engine.snapshot.activeLayers).not.toContain("layer.renamed");
    expect(output.clearLayerFilter).toHaveBeenCalledWith("layer.renamed");
    expect(() => engine.moveLayer("missing", 0)).toThrow("active layers");
  });

  it("schedules validated gain and pan automation for active layers", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000 });
    await engine.playSamples("automation.pad", new Float32Array(32).fill(0.1), 8000);
    const gainLane = [{ timeSeconds: 0, value: 0.2 }, { timeSeconds: 8, value: 0.8, curve: "linear" as const }];
    const panLane = [{ timeSeconds: 0, value: -0.5 }, { timeSeconds: 4, value: 0.5, curve: "exponential" as const }];
    engine.scheduleLayerGain("automation.pad", gainLane);
    engine.scheduleLayerPan("automation.pad", panLane);
    expect(output.scheduleLayerGain).toHaveBeenCalledWith("automation.pad", gainLane);
    expect(output.scheduleLayerPan).toHaveBeenCalledWith("automation.pad", panLane);
    expect(() => engine.scheduleLayerGain("missing", gainLane)).toThrow("active layer");
    expect(() => engine.scheduleLayerPan("automation.pad", [{ timeSeconds: 1, value: 2 }])).toThrow(RangeError);
    engine.cancelLayerAutomation("automation.pad");
    expect(output.cancelLayerAutomation).toHaveBeenCalledWith("automation.pad");
  });

  it("exposes bounded looping and tempo-synced automation lanes", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000 });
    await engine.playSamples("automation.tempo", new Float32Array(32).fill(0.1), 8000);
    const lane = {
      timebase: "beats" as const,
      tempoBpm: 96,
      loopCount: 4,
      points: [{ position: 0, value: 0.2 }, { position: 4, value: 0.9, curve: "linear" as const }]
    };
    engine.scheduleLayerGainLane("automation.tempo", lane);
    expect(output.scheduleLayerGainLane).toHaveBeenCalledWith("automation.tempo", lane);
    expect(() => engine.scheduleLayerGainLane("missing", lane)).toThrow("active layer");
  });

  it("stores and applies per-layer filter settings before playback", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000 });
    const settings = { type: "lowpass" as const, frequencyHz: 1800, resonanceQ: 2.4 };
    engine.setLayerFilter("ambient.rain", settings);
    await engine.playSamples("ambient.rain", new Float32Array(32).fill(0.1), 8000);
    expect(output.setLayerFilter).toHaveBeenCalledWith("ambient.rain", settings, 0);
    expect(output.filter).toEqual(settings);
  });

  it("rejects invalid per-layer filter parameters", () => {
    const engine = new T_Engine(createOutput(), { sampleRate: 8000 });
    expect(() => engine.setLayerFilter("x", { type: "lowpass", frequencyHz: Number.NaN, resonanceQ: 1 })).toThrow(RangeError);
    expect(() => engine.setLayerFilter("x", { type: "lowpass", frequencyHz: 2000, resonanceQ: 25 })).toThrow(RangeError);
  });

  it("plays built-in procedural sources through the reusable runtime API", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000 });
    await engine.playProceduralSource("layer.am", {
      type: "am-tone", durationSeconds: 0.25, frequencyHz: 220,
      modulationRateHz: 3, modulationDepth: 0.7, seed: 12
    });
    expect(output.startLayer).toHaveBeenCalledWith("layer.am", expect.any(Float32Array), 8000, {
      gain: 1, pan: 0, fadeInSeconds: 0.8, loop: true
    });
    expect(engine.snapshot.activeLayers).toContain("layer.am");
  });

  it("exports and imports a versioned scene with layer processing settings", () => {
    const firstOutput = createOutput();
    const first = new T_Engine(firstOutput, { sampleRate: 8000 });
    first.setMasterGain(0.4);
    first.setSpectralTilt(1.5);
    first.setLayerGain("rain.custom", 0.6);
    first.setLayerPan("rain.custom", -0.25);
    first.setLayerFilter("rain.custom", { type: "lowpass", frequencyHz: 2400, resonanceQ: 1.4 });
    first.setLayerEffects("rain.custom", [{ id: "reverb", type: "reverb", decaySeconds: 2, mix: 0.2 }]);
    const serialized = first.exportPreset("Night rain");

    const secondOutput = createOutput();
    const second = new T_Engine(secondOutput, { sampleRate: 8000 });
    second.importPreset(serialized);
    const restored = second.createPreset();
    expect(restored.name).toBe("Custom scene");
    expect(restored.masterGain).toBe(0.4);
    expect(restored.spectralTiltDbPerOctave).toBe(1.5);
    expect(restored.layers?.["rain.custom"]).toEqual({
      gain: 0.6, pan: -0.25,
      filter: { type: "lowpass", frequencyHz: 2400, resonanceQ: 1.4 },
      effects: [{ id: "reverb", type: "reverb", decaySeconds: 2, mix: 0.2 }]
    });
  });

  it("rejects malformed, oversized and invalid presets without partial mutation", () => {
    const engine = new T_Engine(createOutput(), { sampleRate: 8000 });
    expect(() => engine.importPreset("{broken")).toThrow("valid JSON");
    expect(() => engine.importPreset(" ".repeat(65_537))).toThrow("64 KiB");
    const invalid = JSON.stringify({
      version: 1, masterGain: 0.5,
      layers: { invalid: { filter: { type: "lowpass", frequencyHz: 1, resonanceQ: 1 } } }
    });
    expect(() => engine.importPreset(invalid)).toThrow("filter");
    expect(engine.snapshot.masterGain).toBe(0.22);
  });

  it("rejects empty IDs and non-finite PCM", async () => {
    const engine = new T_Engine(createOutput(), { sampleRate: 8000 });
    await expect(engine.playSamples(" ", new Float32Array([0.1]), 8000)).rejects.toThrow("layer ID");
    await expect(engine.playSamples("bad", new Float32Array([Number.NaN]), 8000)).rejects.toThrow("finite");
  });

  it("removes one-shot layers from the active snapshot when the output ends", async () => {
    const output = createOutput();
    const engine = new T_Engine(output, { sampleRate: 8000 });
    await engine.playSamples("oneshot.chime", new Float32Array(16).fill(0.1), 8000, { loop: false });
    expect(engine.snapshot.activeLayers).toContain("oneshot.chime");
    output.endedHandler?.("oneshot.chime");
    expect(engine.snapshot.activeLayers).not.toContain("oneshot.chime");
  });

  it("requires both crossfade layers to be active", async () => {
    const engine = new T_Engine(createOutput(), { sampleRate: 8000 });
    await engine.playSamples("a", new Float32Array(16).fill(0.1), 8000);
    expect(() => engine.crossfade("a", "b")).toThrow("must already be active");
  });
});
