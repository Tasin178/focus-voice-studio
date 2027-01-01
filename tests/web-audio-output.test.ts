import { describe, expect, it } from "vitest";
import { WebAudioOutput } from "../src/engines/audio/WebAudioOutput";


function createFakeAudioContext(): { context: AudioContext; counts: Record<string, number> } {
  const counts: Record<string, number> = {};
  const count = (name: string) => { counts[name] = (counts[name] ?? 0) + 1; };
  const parameter = (value = 0) => ({
    value,
    cancelScheduledValues: () => {},
    setValueAtTime: (next: number) => { parameterObject.value = next; },
    linearRampToValueAtTime: (next: number) => { parameterObject.value = next; },
    exponentialRampToValueAtTime: (next: number) => { parameterObject.value = next; }
  });
  const parameterObject = parameter(0);
  const node = (extra: Record<string, unknown> = {}) => ({
    connect: () => {}, disconnect: () => {}, ...extra
  });
  const fake = {
    state: "running",
    sampleRate: 8000,
    currentTime: 0,
    baseLatency: 0.01,
    outputLatency: 0.02,
    destination: node(),
    resume: async () => {},
    suspend: async () => {},
    close: async () => {},
    createGain: () => { count("gain"); return node({ gain: parameter() }); },
    createBiquadFilter: () => { count("filter"); return node({ type: "allpass", frequency: parameter(), Q: parameter(), gain: parameter() }); },
    createDynamicsCompressor: () => { count("compressor"); return node({ threshold: parameter(), knee: parameter(), ratio: parameter(), attack: parameter(), release: parameter() }); },
    createAnalyser: () => { count("analyser"); return node({ fftSize: 2048, frequencyBinCount: 1024, smoothingTimeConstant: 0.7, getFloatTimeDomainData: (data: Float32Array) => data.fill(0), getFloatFrequencyData: (data: Float32Array) => data.fill(-90) }); },
    createStereoPanner: () => { count("panner"); return node({ pan: parameter() }); },
    createBufferSource: () => { count("source"); const source = node({ buffer: null, loop: false, onended: null as (() => void) | null, start: () => {}, stop: () => {} }) as unknown as { onended: (() => void) | null; stop: () => void }; source.stop = () => source.onended?.(); return source; },
    createBuffer: (_channels: number, length: number) => { count("buffer"); return { copyToChannel: () => {}, getChannelData: () => new Float32Array(length) }; },
    createDelay: () => { count("delay"); return node({ delayTime: parameter() }); },
    createWaveShaper: () => { count("waveshaper"); return node({ curve: null, oversample: "none" }); },
    createOscillator: () => { count("oscillator"); return node({ frequency: parameter(), start: () => {}, stop: () => {} }); },
    createConvolver: () => { count("convolver"); return node({ buffer: null, normalize: true }); }
  };
  return { context: fake as unknown as AudioContext, counts };
}

describe("WebAudioOutput argument validation", () => {
  it("rejects infinite raw gain instead of clamping it to full scale", () => {
    const output = new WebAudioOutput();
    expect(() => output.setLayerGain("missing", Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("rejects infinite pan and negative automation ramps", () => {
    const output = new WebAudioOutput();
    expect(() => output.setLayerPan("missing", Number.NEGATIVE_INFINITY)).toThrow(RangeError);
    expect(() => output.setLayerGain("missing", 0.5, -0.01)).toThrow(RangeError);
    expect(() => output.setLayerPan("missing", 0, -0.01)).toThrow(RangeError);
  });

  it("rejects negative or non-finite stop fades even for inactive layers", () => {
    const output = new WebAudioOutput();
    expect(() => output.stopLayer("missing", -1)).toThrow(RangeError);
    expect(() => output.stopLayer("missing", Number.NaN)).toThrow(RangeError);
  });
  it("survives repeated Web Audio layer and effect graph lifecycles", async () => {
    const fake = createFakeAudioContext();
    const output = new WebAudioOutput(() => fake.context);
    for (let index = 0; index < 12; index++) {
      const id = "soak." + index;
      await output.startLayer(id, new Float32Array(256).fill(0.02), 8000, { fadeInSeconds: 0 });
      output.setLayerEffects(id, [
        { id: "chorus", type: "chorus", rateHz: 0.7, depth: 0.004, delayMs: 16 },
        { id: "saturation", type: "saturation", amount: 0.15 }
      ]);
      output.scheduleLayerGain(id, [{ timeSeconds: 0, value: 0.2 }, { timeSeconds: 1, value: 0.7 }]);
      output.scheduleLayerPan(id, [{ timeSeconds: 0, value: -0.3 }, { timeSeconds: 1, value: 0.3 }]);
      output.stopLayer(id, 0);
      expect(output.getDiagnostics().activeLayers).toBe(0);
    }
    await output.dispose();
    expect(fake.counts.source).toBe(12);
    expect(fake.counts.oscillator).toBe(12);
  });

  it("builds real Web Audio nodes for delay, chorus, tremolo, saturation and reverb", async () => {
    const fake = createFakeAudioContext();
    const output = new WebAudioOutput(() => fake.context);
    output.setLayerEffects("synth.pad", [
      { id: "delay", type: "delay", timeSeconds: 0.25, feedback: 0.3, mix: 0.25 },
      { id: "chorus", type: "chorus", rateHz: 0.8, depth: 0.006, delayMs: 18 },
      { id: "tremolo", type: "tremolo", rateHz: 4, depth: 0.2 },
      { id: "sat", type: "saturation", amount: 0.3 },
      { id: "reverb", type: "reverb", decaySeconds: 1.8, mix: 0.2 }
    ]);
    await output.startLayer("synth.pad", new Float32Array(128).fill(0.1), 8000, { fadeInSeconds: 0 });
    expect(fake.counts.delay).toBe(2);
    expect(fake.counts.oscillator).toBe(2);
    expect(fake.counts.waveshaper).toBe(1);
    expect(fake.counts.convolver).toBe(1);
    expect(fake.counts.analyser).toBe(1);
    output.setLayerEffects("synth.pad", [{ id: "sat-only", type: "saturation", amount: 0.1 }]);
    expect(fake.counts.waveshaper).toBe(2);
    await output.dispose();
  });

  it("validates automation lanes before scheduling", () => {
    const output = new WebAudioOutput();
    expect(() => output.scheduleLayerGain?.("missing", [])).toThrow(RangeError);
    expect(() => output.scheduleLayerGain?.("missing", [{ timeSeconds: 0, value: 1.2 }])).toThrow(RangeError);
    expect(() => output.scheduleLayerPan?.("missing", [{ timeSeconds: 2, value: 0.2 }, { timeSeconds: 1, value: -0.2 }])).toThrow(RangeError);
    expect(() => output.scheduleLayerGain?.("missing", [{ timeSeconds: 0, value: 0.2, curve: "unknown" as never }])).toThrow(RangeError);
  });

  it("schedules finite looping beat-based automation on the audio clock", async () => {
    const fake = createFakeAudioContext();
    const output = new WebAudioOutput(() => fake.context);
    await output.startLayer("tempo.pad", new Float32Array(128).fill(0.1), 8000, { fadeInSeconds: 0 });
    output.scheduleLayerGainLane("tempo.pad", {
      timebase: "beats",
      tempoBpm: 120,
      loopCount: 3,
      points: [
        { position: 0, value: 0.2 },
        { position: 2, value: 0.8, curve: "linear" },
        { position: 4, value: 0.4, curve: "linear" }
      ]
    });
    output.scheduleLayerPanLane("tempo.pad", {
      timebase: "seconds",
      loopCount: 2,
      points: [{ position: 0, value: -0.5 }, { position: 1.5, value: 0.5 }]
    });
    expect(() => output.scheduleLayerGainLane("tempo.pad", {
      timebase: "beats", tempoBpm: 500, loopCount: 2,
      points: [{ position: 0, value: 0 }, { position: 4, value: 1 }]
    })).toThrow(RangeError);
    expect(() => output.scheduleLayerGainLane("tempo.pad", {
      timebase: "seconds", loopCount: 257,
      points: [{ position: 0, value: 0 }, { position: 1, value: 1 }]
    })).toThrow(RangeError);
    await output.dispose();
  });

  it("rejects unsafe effect-chain parameters before building audio nodes", () => {
    const output = new WebAudioOutput();
    expect(() => output.setLayerEffects?.("layer", [
      { id: "delay", type: "delay", timeSeconds: 0.2, feedback: 0.95, mix: 0.5 }
    ])).toThrow(RangeError);
    expect(() => output.setLayerEffects?.("layer", [
      { id: "chorus", type: "chorus", rateHz: 10, depth: 0.01, delayMs: 20 }
    ])).toThrow(RangeError);
    expect(() => output.setLayerEffects?.("layer", [
      { id: "same", type: "tremolo", rateHz: 4, depth: 0.5 },
      { id: "same", type: "saturation", amount: 0.2 }
    ])).toThrow(RangeError);
  });

});
