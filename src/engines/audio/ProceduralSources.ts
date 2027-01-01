/**
 * Reusable, deterministic procedural source generators for T_Engine.
 *
 * These are sound-design primitives, not claims that a given frequency improves
 * attention, sleep, or health. Frequencies are user-selected acoustic parameters.
 */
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

function wave(phase: number, waveform: ToneWaveform): number {
  const cycle = phase / (Math.PI * 2);
  switch (waveform) {
    case "triangle": return (2 / Math.PI) * Math.asin(Math.sin(phase));
    case "square": return Math.sin(phase) >= 0 ? 1 : -1;
    case "sawtooth": return 2 * (cycle - Math.floor(cycle + 0.5));
    default: return Math.sin(phase);
  }
}

function envelope(index: number, count: number, sampleRate: number, fadeIn: number, fadeOut: number): number {
  const elapsed = index / sampleRate;
  const remaining = (count - 1 - index) / sampleRate;
  const attack = fadeIn > 0 ? Math.min(1, elapsed / fadeIn) : 1;
  const release = fadeOut > 0 ? Math.min(1, remaining / fadeOut) : 1;
  return Math.min(attack, release);
}

/** Generate a mono, band-limited-by-Nyquist oscillator with click-reducing edge fades. */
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

  for (let i = 0; i < count; i++) {
    samples[i] = amplitude * wave(phaseOffset + increment * i, waveform) *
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
  return result;
}
