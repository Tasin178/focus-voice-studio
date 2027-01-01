export type NoiseColor = "white" | "pink" | "brown";

export interface NoiseBufferOptions {
  sampleRate: number;
  seconds?: number;
  color: NoiseColor;
  seed?: number;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function normalize(samples: Float32Array): void {
  let mean = 0;
  for (const sample of samples) mean += sample;
  mean /= samples.length;
  let peak = 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    const centered = samples[i] - mean;
    samples[i] = centered;
    peak = Math.max(peak, Math.abs(centered));
    sumSquares += centered * centered;
  }
  if (peak > 0 && samples.length > 0) {
    // Peak-only normalization made correlated pink noise substantially quieter
    // than white noise. Balance RMS loudness across colors while preserving headroom.
    const rms = Math.sqrt(sumSquares / samples.length);
    const scale = Math.min(0.30 / Math.max(rms, 1e-12), 0.95 / peak);
    for (let i = 0; i < samples.length; i++) samples[i] *= scale;
  }
}

/** Creates deterministic testable noise. Seeded output is for reproducible tests, not cryptography. */
export function createNoiseSamples(options: NoiseBufferOptions): Float32Array {
  const { sampleRate, color, seed = 0x51f15e } = options;
  const seconds = options.seconds ?? 4;
  if (!Number.isFinite(sampleRate) || sampleRate < 8_000) throw new RangeError("sampleRate must be at least 8000 Hz");
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 30) throw new RangeError("seconds must be in (0, 30]");
  const count = Math.floor(sampleRate * seconds);
  const samples = new Float32Array(count);
  const random = seededRandom(seed);

  if (color === "white") {
    for (let i = 0; i < count; i++) samples[i] = random() * 2 - 1;
  } else if (color === "pink") {
    // Voss-McCartney octave-row approximation; spectral accuracy is verified separately.
    const rows = new Float64Array(16);
    let sum = 0;
    for (let row = 0; row < rows.length; row++) {
      rows[row] = random() * 2 - 1;
      sum += rows[row];
    }
    let counter = 0;
    for (let i = 0; i < count; i++) {
      counter++;
      let changed = 0;
      while (((counter & (1 << changed)) === 0) && changed < rows.length - 1) changed++;
      sum -= rows[changed];
      rows[changed] = random() * 2 - 1;
      sum += rows[changed];
      samples[i] = (sum + (random() * 2 - 1)) / (rows.length + 1);
    }
  } else {
    // Leaky integration limits unbounded random-walk drift; normalize removes DC.
    let state = 0;
    for (let i = 0; i < count; i++) {
      state = state * 0.997 + (random() * 2 - 1) * 0.035;
      samples[i] = state;
    }
  }

  normalize(samples);
  return samples;
}
