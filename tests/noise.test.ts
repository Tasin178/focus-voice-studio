import { describe, expect, it } from "vitest";
import { createNoiseSamples } from "../src/audio/noise";

describe("createNoiseSamples", () => {
  it("is deterministic with a fixed seed", () => {
    const a = createNoiseSamples({ sampleRate: 8000, seconds: 1, color: "pink", seed: 42 });
    const b = createNoiseSamples({ sampleRate: 8000, seconds: 1, color: "pink", seed: 42 });
    expect(Array.from(a)).toEqual(Array.from(b));
  });
  it("creates finite bounded samples for each color", () => {
    for (const color of ["white", "pink", "brown"] as const) {
      const samples = createNoiseSamples({ sampleRate: 8000, seconds: 1, color, seed: 7 });
      expect(samples.length).toBe(8000);
      expect([...samples].every(Number.isFinite)).toBe(true);
      expect(Math.max(...samples.slice(0, 1000).map(Math.abs))).toBeLessThanOrEqual(0.721);
    }
  });
  it("rejects invalid sample rates and durations", () => {
    expect(() => createNoiseSamples({ sampleRate: 1000, color: "white" })).toThrow(RangeError);
    expect(() => createNoiseSamples({ sampleRate: 48000, seconds: 31, color: "pink" })).toThrow(RangeError);
  });
});