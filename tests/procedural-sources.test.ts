import { describe, expect, it } from "vitest";
import { createMultiToneSamples, createToneSamples } from "../src/engines/audio/ProceduralSources";

describe("procedural tonal sources", () => {
  it("creates deterministic finite sine samples at a user-selected frequency", () => {
    const options = { sampleRate: 48_000, durationSeconds: 1, frequencyHz: 440, amplitude: 0.2 };
    const first = createToneSamples(options);
    const second = createToneSamples(options);
    expect(first).toEqual(second);
    expect(first.length).toBe(48_000);
    expect(Math.max(...first.slice(100, 1_000))).toBeLessThanOrEqual(0.200001);
    expect(first.every(Number.isFinite)).toBe(true);
  });

  it("supports alternate oscillator shapes", () => {
    for (const waveform of ["sine", "triangle", "square", "sawtooth"] as const) {
      const samples = createToneSamples({
        sampleRate: 48_000, durationSeconds: 0.1, frequencyHz: 220, waveform
      });
      expect(samples.length).toBe(4_800);
      expect(samples.every(Number.isFinite)).toBe(true);
      expect(Math.max(...samples)).toBeLessThanOrEqual(0.150001);
      expect(Math.min(...samples)).toBeGreaterThanOrEqual(-0.150001);
    }
  });

  it("mixes multiple frequencies without exceeding the configured amplitude", () => {
    const samples = createMultiToneSamples({
      sampleRate: 48_000, durationSeconds: 0.25, frequenciesHz: [110, 220, 440], amplitude: 0.3
    });
    expect(samples.length).toBe(12_000);
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(Math.max(...samples)).toBeLessThanOrEqual(0.300001);
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(-0.300001);
  });

  it("rejects invalid and above-Nyquist frequencies", () => {
    expect(() => createToneSamples({
      sampleRate: 48_000, durationSeconds: 1, frequencyHz: 0
    })).toThrow(RangeError);
    expect(() => createToneSamples({
      sampleRate: 48_000, durationSeconds: 1, frequencyHz: 24_000
    })).toThrow(RangeError);
  });

  it("rejects invalid multi-tone configurations", () => {
    expect(() => createMultiToneSamples({
      sampleRate: 48_000, durationSeconds: 1, frequenciesHz: []
    })).toThrow(RangeError);
  });
});


describe("procedural source catalogue", () => {
  const families = [
    "white-noise", "pink-noise", "brown-noise", "blue-noise", "violet-noise",
    "lowpass-noise", "sine-oscillator", "triangle-oscillator", "square-oscillator",
    "sawtooth-oscillator", "multi-tone", "am-tone", "frequency-sweep",
    "harmonic-stack", "pulse-train", "sample-hold"
  ] as const;

  it("generates every catalogue family deterministically with bounded finite samples", async () => {
    const { createProceduralSourceSamples } = await import("../src/engines/audio/ProceduralSources");
    for (const type of families) {
      const options = {
        type, sampleRate: 8000, durationSeconds: 0.25, seed: 12345,
        amplitude: 0.4, frequencyHz: 180, endFrequencyHz: 900,
        modulationRateHz: 5, modulationDepth: 0.6
      };
      const first = createProceduralSourceSamples(options);
      const second = createProceduralSourceSamples(options);
      expect(first).toEqual(second);
      expect(first.length).toBe(2000);
      expect(first.every(Number.isFinite)).toBe(true);
      expect(Math.max(...first.map(Math.abs))).toBeLessThanOrEqual(0.951);
    }
  });

  it("rejects non-finite generator controls and invalid modulation depth", async () => {
    const { createProceduralSourceSamples } = await import("../src/engines/audio/ProceduralSources");
    expect(() => createProceduralSourceSamples({
      type: "am-tone", sampleRate: 48000, durationSeconds: 1, frequencyHz: Infinity
    })).toThrow(RangeError);
    expect(() => createProceduralSourceSamples({
      type: "am-tone", sampleRate: 48000, durationSeconds: 1, modulationDepth: 1.1
    })).toThrow(RangeError);
  });
});
