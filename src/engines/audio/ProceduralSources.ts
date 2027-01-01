/**
 * Reusable, deterministic procedural source generators for T_Engine.
 *
 * These are sound-design primitives, not claims that a given frequency improves
 * attention, sleep, or health. Frequencies are user-selected acoustic parameters.
 */
import { createNoiseSamples } from "../../audio/noise";

export type ToneWaveform = "sine" | "triangle" | "square" | "sawtooth";

export interface ToneSourceOptions {
  sampleRate: number;
  durationSeconds: number;
  frequencyHz: number;
  amplitude?: number;
  waveform?: ToneWaveform;
  phaseRadians?: number;
  fadeInSeconds?: number;
  fadeOutSeconds?: number;
}

export interface MultiToneSourceOptions extends Omit<ToneSourceOptions, "frequencyHz" | "waveform"> {
  frequenciesHz: number[];
  waveform?: ToneWaveform;
}

function finite(value: number, label: string): void {
  if (!Number.isFinite(value)) throw new RangeError(label + " must be finite.");
}

function validate(options: ToneSourceOptions): void {
  finite(options.sampleRate, "sampleRate");
  finite(options.durationSeconds, "durationSeconds");
  finite(options.frequencyHz, "frequencyHz");
  finite(options.amplitude ?? 0.15, "amplitude");
  finite(options.phaseRadians ?? 0, "phaseRadians");
  finite(options.fadeInSeconds ?? 0.015, "fadeInSeconds");
  finite(options.fadeOutSeconds ?? 0.02, "fadeOutSeconds");
  if (options.sampleRate < 8_000 || options.sampleRate > 192_000) {
    throw new RangeError("sampleRate must be between 8000 and 192000 Hz.");
  }
  if (options.durationSeconds <= 0 || options.durationSeconds > 120) {
    throw new RangeError("durationSeconds must be in (0, 120].");
  }
  if (options.frequencyHz <= 0 || options.frequencyHz >= options.sampleRate / 2) {
    throw new RangeError("frequencyHz must be above 0 and below the Nyquist frequency.");
  }
  if ((options.amplitude ?? 0.15) < 0 || (options.amplitude ?? 0.15) > 1) {
    throw new RangeError("amplitude must be in [0, 1].");
  }
  if ((options.fadeInSeconds ?? 0.015) < 0 || (options.fadeOutSeconds ?? 0.02) < 0 ||
      (options.fadeInSeconds ?? 0.015) + (options.fadeOutSeconds ?? 0.02) > options.durationSeconds) {
    throw new RangeError("Fades must be non-negative and fit inside the source duration.");
  }
}

function wave(phase: number, waveform: ToneWaveform, maxHarmonics: number): number {
  if (waveform === "sine") return Math.sin(phase);
  let value = 0;
  let normalization = 0;
  if (waveform === "triangle") {
    let sign = 1;
    for (let harmonic = 1; harmonic <= maxHarmonics; harmonic += 2) {
      const weight = 1 / (harmonic * harmonic);
      value += sign * weight * Math.sin(harmonic * phase);
      normalization += weight;
      sign *= -1;
    }
  } else if (waveform === "square") {
    for (let harmonic = 1; harmonic <= maxHarmonics; harmonic += 2) {
      const weight = 1 / harmonic;
      value += weight * Math.sin(harmonic * phase);
      normalization += weight;
    }
  } else {
    for (let harmonic = 1; harmonic <= maxHarmonics; harmonic++) {
      const weight = (harmonic % 2 === 0 ? -1 : 1) / harmonic;
      value += weight * Math.sin(harmonic * phase);
      normalization += Math.abs(weight);
    }
  }
  return normalization > 0 ? value / normalization : 0;
}

function envelope(index: number, count: number, sampleRate: number, fadeIn: number, fadeOut: number): number {
  const elapsed = index / sampleRate;
  const remaining = (count - 1 - index) / sampleRate;
  const attack = fadeIn > 0 ? Math.min(1, elapsed / fadeIn) : 1;
  const release = fadeOut > 0 ? Math.min(1, remaining / fadeOut) : 1;
  return Math.min(attack, release);
}

/** Generate a mono oscillator; non-sine shapes use Nyquist-limited additive harmonics. */
export function createToneSamples(options: ToneSourceOptions): Float32Array {
  validate(options);
  const count = Math.floor(options.sampleRate * options.durationSeconds);
  const samples = new Float32Array(count);
  const amplitude = options.amplitude ?? 0.15;
  const waveform = options.waveform ?? "sine";
  const phaseOffset = options.phaseRadians ?? 0;
  const fadeIn = options.fadeInSeconds ?? 0.015;
  const fadeOut = options.fadeOutSeconds ?? 0.02;
  const increment = Math.PI * 2 * options.frequencyHz / options.sampleRate;
  const maxHarmonics = Math.max(1, Math.min(128,
    Math.floor((options.sampleRate * 0.49) / options.frequencyHz)));

  for (let i = 0; i < count; i++) {
    samples[i] = amplitude * wave(phaseOffset + increment * i, waveform, maxHarmonics) *
      envelope(i, count, options.sampleRate, fadeIn, fadeOut);
  }
  return samples;
}

/** Generate a normalized mix of user-selected oscillator frequencies. */
export function createMultiToneSamples(options: MultiToneSourceOptions): Float32Array {
  if (!Array.isArray(options.frequenciesHz) || options.frequenciesHz.length === 0 ||
      options.frequenciesHz.length > 32) {
    throw new RangeError("frequenciesHz must contain between 1 and 32 frequencies.");
  }
  const sources = options.frequenciesHz.map(frequencyHz => createToneSamples({
    sampleRate: options.sampleRate,
    durationSeconds: options.durationSeconds,
    frequencyHz,
    amplitude: 1,
    waveform: options.waveform,
    fadeInSeconds: options.fadeInSeconds,
    fadeOutSeconds: options.fadeOutSeconds
  }));
  const result = new Float32Array(sources[0].length);
  const scale = (options.amplitude ?? 0.15) / sources.length;
  if (!Number.isFinite(scale) || scale < 0 || scale > 1) {
    throw new RangeError("amplitude must be in [0, 1].");
  }
  for (const source of sources) {
    for (let i = 0; i < result.length; i++) result[i] += source[i] * scale;
  }
  return limitSourcePeak(result);
}


/** Extensible built-in generator catalogue. All generators are deterministic for a given seed. */
export type ProceduralSourceType =
  | "white-noise" | "pink-noise" | "brown-noise" | "blue-noise" | "violet-noise"
  | "sine-oscillator" | "triangle-oscillator" | "square-oscillator" | "sawtooth-oscillator"
  | "multi-tone" | "am-tone" | "frequency-sweep" | "harmonic-stack"
  | "pulse-train" | "sample-hold" | "lowpass-noise";

export interface ProceduralSourceOptions {
  type: ProceduralSourceType;
  sampleRate: number;
  durationSeconds: number;
  seed?: number;
  amplitude?: number;
  frequencyHz?: number;
  endFrequencyHz?: number;
  waveform?: ToneWaveform;
  frequenciesHz?: number[];
  modulationRateHz?: number;
  modulationDepth?: number;
  pulseWidth?: number;
}

function sourceRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function limitSourcePeak(samples: Float32Array, ceiling = 0.95): Float32Array {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak > ceiling) {
    const scale = ceiling / peak;
    for (let i = 0; i < samples.length; i++) samples[i] *= scale;
  }
  return samples;
}

export function validateProceduralSourceOptions(options: ProceduralSourceOptions): void {
  const allowedTypes: ProceduralSourceType[] = [
    "white-noise", "pink-noise", "brown-noise", "blue-noise", "violet-noise",
    "sine-oscillator", "triangle-oscillator", "square-oscillator", "sawtooth-oscillator",
    "multi-tone", "am-tone", "frequency-sweep", "harmonic-stack", "pulse-train",
    "sample-hold", "lowpass-noise"
  ];
  if (!allowedTypes.includes(options.type)) throw new RangeError("Unsupported procedural source type.");
  if (!Number.isFinite(options.sampleRate) || options.sampleRate < 8_000 || options.sampleRate > 192_000)
    throw new RangeError("sampleRate must be between 8000 and 192000 Hz.");
  if (!Number.isFinite(options.durationSeconds) || options.durationSeconds <= 0 || options.durationSeconds > 120)
    throw new RangeError("durationSeconds must be in (0, 120].");
  if (!Number.isFinite(options.amplitude ?? 0.18) || (options.amplitude ?? 0.18) < 0 || (options.amplitude ?? 0.18) > 1)
    throw new RangeError("amplitude must be in [0, 1].");
  const nyquist = options.sampleRate / 2;
  for (const [label, value] of [
    ["frequencyHz", options.frequencyHz ?? 220],
    ["endFrequencyHz", options.endFrequencyHz ?? 880],
    ["modulationRateHz", options.modulationRateHz ?? 4]
  ] as const) {
    if (!Number.isFinite(value) || value <= 0 || value >= nyquist)
      throw new RangeError(label + " must be above 0 and below Nyquist.");
  }
  if (!Number.isFinite(options.modulationDepth ?? 0.5) ||
      (options.modulationDepth ?? 0.5) < 0 || (options.modulationDepth ?? 0.5) > 1)
    throw new RangeError("modulationDepth must be in [0, 1].");
  if (!Number.isFinite(options.pulseWidth ?? 0.5) ||
      (options.pulseWidth ?? 0.5) <= 0.01 || (options.pulseWidth ?? 0.5) >= 0.99)
    throw new RangeError("pulseWidth must be in (0.01, 0.99).");
}

/** Generate a built-in source as PCM. These are sound-design primitives, not efficacy claims. */
export function createProceduralSourceSamples(options: ProceduralSourceOptions): Float32Array {
  validateProceduralSourceOptions(options);
  const { sampleRate, durationSeconds, type } = options;
  const count = Math.floor(sampleRate * durationSeconds);
  const amplitude = options.amplitude ?? 0.18;
  const frequency = options.frequencyHz ?? 220;
  const endFrequency = options.endFrequencyHz ?? 880;
  const modulationRate = options.modulationRateHz ?? 4;
  const modulationDepth = options.modulationDepth ?? 0.5;
  const pulseWidth = options.pulseWidth ?? 0.5;
  const seed = options.seed ?? 0x71e91;
  const random = sourceRandom(seed);
  const result = new Float32Array(count);

  if (type === "white-noise" || type === "pink-noise" || type === "brown-noise") {
    const color = type === "white-noise" ? "white" : type === "pink-noise" ? "pink" : "brown";
    const source = createNoiseSamples({ sampleRate, seconds: durationSeconds, color, seed });
    let peak = 0;
    for (const sample of source) peak = Math.max(peak, Math.abs(sample));
    const scale = Math.min(amplitude / 0.30, 0.95 / Math.max(peak, 1e-12));
    for (let i = 0; i < count; i++) result[i] = source[i] * scale;
    return result;
  }

  if (type === "blue-noise" || type === "violet-noise") {
    let previous = 0;
    let previousDifference = 0;
    for (let i = 0; i < count; i++) {
      const white = random() * 2 - 1;
      const difference = white - previous;
      result[i] = type === "blue-noise"
        ? difference * amplitude * 0.5
        : (difference - previousDifference) * amplitude * 0.25;
      previous = white;
      previousDifference = difference;
    }
    return limitSourcePeak(result);
  }

  if (type === "lowpass-noise") {
    const alpha = 1 - Math.exp(-2 * Math.PI * Math.min(frequency, sampleRate * 0.45) / sampleRate);
    let state = 0;
    for (let i = 0; i < count; i++) {
      state += alpha * ((random() * 2 - 1) - state);
      result[i] = state * amplitude;
    }
    return limitSourcePeak(result);
  }

  const waveform: ToneWaveform =
    type === "sine-oscillator" ? "sine" :
    type === "triangle-oscillator" ? "triangle" :
    type === "square-oscillator" ? "square" :
    type === "sawtooth-oscillator" ? "sawtooth" : options.waveform ?? "sine";

  if (type === "multi-tone") {
    const frequencies = options.frequenciesHz ??
      [frequency, Math.min(frequency * 1.5, sampleRate * 0.45), Math.min(frequency * 2, sampleRate * 0.45)];
    return limitSourcePeak(createMultiToneSamples({
      sampleRate, durationSeconds, frequenciesHz: frequencies, amplitude, waveform
    }));
  }

  if (type === "harmonic-stack") {
    const harmonics = options.frequenciesHz ??
      [1, 2, 3, 4, 5].map(n => frequency * n).filter(value => value < sampleRate * 0.49);
    if (harmonics.length === 0) throw new RangeError("The base frequency is too high for a harmonic stack.");
    return limitSourcePeak(createMultiToneSamples({
      sampleRate, durationSeconds, frequenciesHz: harmonics, amplitude, waveform
    }));
  }

  let phase = 0;
  let heldSample = random() * 2 - 1;
  let heldStep = -1;
  for (let i = 0; i < count; i++) {
    const time = i / sampleRate;
    let sample: number;
    if (type === "frequency-sweep") {
      const slope = (endFrequency - frequency) / durationSeconds;
      phase += 2 * Math.PI * (frequency + slope * time) / sampleRate;
      sample = Math.sin(phase);
    } else if (type === "am-tone") {
      const modulator = (1 - modulationDepth) +
        modulationDepth * (0.5 + 0.5 * Math.sin(2 * Math.PI * modulationRate * time));
      sample = Math.sin(2 * Math.PI * frequency * time) * modulator;
    } else if (type === "pulse-train") {
      sample = (time * frequency) % 1 < pulseWidth ? 1 : -1;
    } else if (type === "sample-hold") {
      const step = Math.floor(time * modulationRate);
      if (step !== heldStep) {
        heldSample = random() * 2 - 1;
        heldStep = step;
      }
      sample = heldSample;
    } else {
      sample = wave(2 * Math.PI * frequency * time, waveform,
        Math.max(1, Math.min(128, Math.floor(sampleRate * 0.49 / frequency))));
    }
    result[i] = sample * amplitude;
  }
  return limitSourcePeak(result);
}
