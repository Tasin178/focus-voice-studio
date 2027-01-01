import { describe, expect, it } from "vitest";
import { createNoiseSamples } from "../src/audio/noise";

function octaveBandLevels(samples: Float32Array, sampleRate: number): number[] {
  const fftSize = 8192;
  const hopSize = fftSize / 2;
  const bins = fftSize / 2;
  const accumulated = new Float64Array(bins);
  let segments = 0;

  for (let start = 0; start + fftSize <= samples.length; start += hopSize) {
    const real = new Float64Array(fftSize);
    const imaginary = new Float64Array(fftSize);
    for (let index = 0; index < fftSize; index++) {
      const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (fftSize - 1));
      real[index] = samples[start + index] * window;
    }

    // In-place radix-2 FFT bit-reversal permutation.
    for (let index = 1, reversed = 0; index < fftSize; index++) {
      let bit = fftSize >> 1;
      for (; (reversed & bit) !== 0; bit >>= 1) reversed ^= bit;
      reversed ^= bit;
      if (index < reversed) {
        const realValue = real[index];
        real[index] = real[reversed];
        real[reversed] = realValue;
        const imaginaryValue = imaginary[index];
        imaginary[index] = imaginary[reversed];
        imaginary[reversed] = imaginaryValue;
      }
    }

    for (let width = 2; width <= fftSize; width *= 2) {
      const half = width / 2;
      const angle = (-2 * Math.PI) / width;
      const stepReal = Math.cos(angle);
      const stepImaginary = Math.sin(angle);
      for (let base = 0; base < fftSize; base += width) {
        let twiddleReal = 1;
        let twiddleImaginary = 0;
        for (let offset = 0; offset < half; offset++) {
          const even = base + offset;
          const odd = even + half;
          const transformedReal = real[odd] * twiddleReal - imaginary[odd] * twiddleImaginary;
          const transformedImaginary = real[odd] * twiddleImaginary + imaginary[odd] * twiddleReal;
          real[odd] = real[even] - transformedReal;
          imaginary[odd] = imaginary[even] - transformedImaginary;
          real[even] += transformedReal;
          imaginary[even] += transformedImaginary;
          const nextReal = twiddleReal * stepReal - twiddleImaginary * stepImaginary;
          twiddleImaginary = twiddleReal * stepImaginary + twiddleImaginary * stepReal;
          twiddleReal = nextReal;
        }
      }
    }

    for (let bin = 1; bin < bins; bin++) {
      accumulated[bin] += real[bin] * real[bin] + imaginary[bin] * imaginary[bin];
    }
    segments++;
  }

  const ranges: Array<[number, number]> = [
    [40, 80], [80, 160], [160, 320], [320, 640], [640, 1280], [1280, 2560]
  ];
  return ranges.map(([low, high]) => {
    let power = 0;
    let count = 0;
    for (let bin = 1; bin < bins; bin++) {
      const frequency = (bin * sampleRate) / fftSize;
      if (frequency >= low && frequency < high) {
        power += accumulated[bin] / Math.max(1, segments);
        count++;
      }
    }
    return 10 * Math.log10(power / Math.max(1, count));
  });
}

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
      expect(Math.max(...samples.slice(0, 1000).map(Math.abs))).toBeLessThanOrEqual(0.951);
    }
  });

  it("balances RMS loudness across noise colors without exceeding headroom", () => {
    const levels = (["white", "pink", "brown"] as const).map(color => {
      const samples = createNoiseSamples({ sampleRate: 8000, seconds: 4, color, seed: 7 });
      const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
      const peak = Math.max(...samples.map(Math.abs));
      expect(peak).toBeLessThanOrEqual(0.951);
      return rms;
    });
    expect(Math.min(...levels) / Math.max(...levels)).toBeGreaterThan(0.75);
  });

  it("keeps the expected spectral tilt across octave bands", () => {
    const expected: Record<"white" | "pink" | "brown", [number, number]> = {
      white: [-2, 2],
      pink: [-5, -1],
      brown: [-8.5, -3.5]
    };

    for (const color of ["white", "pink", "brown"] as const) {
      const samples = createNoiseSamples({ sampleRate: 8000, seconds: 16, color, seed: 42 });
      const levels = octaveBandLevels(samples, 8000);
      const octaveSlopes = levels.slice(1).map((level, index) => level - levels[index]);
      const [minimum, maximum] = expected[color];
      for (const slope of octaveSlopes) {
        expect(slope, color + " octave slope").toBeGreaterThan(minimum);
        expect(slope, color + " octave slope").toBeLessThan(maximum);
      }
    }
  });

  it("rejects invalid sample rates and durations", () => {
    expect(() => createNoiseSamples({ sampleRate: 1000, color: "white" })).toThrow(RangeError);
    expect(() => createNoiseSamples({ sampleRate: 48000, seconds: 31, color: "pink" })).toThrow(RangeError);
  });
});
