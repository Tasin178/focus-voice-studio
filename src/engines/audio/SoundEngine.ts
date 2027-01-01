import { createNoiseSamples, type NoiseColor } from "../../audio/noise";
import type { AudioEngineSnapshot, AudioOutput } from "./AudioOutput";

export interface NoiseGenerator {
  (color: NoiseColor, sampleRate: number, seed: number): Float32Array;
}

function createSeed(): number {
  const values = new Uint32Array(1);
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) crypto.getRandomValues(values);
  else values[0] = Math.floor(Math.random() * 0xffffffff);
  return values[0] || 1;
}

export class SoundEngine {
  private active = new Set<NoiseColor>();
  private masterGain = 0.22;
  private muted = false;
  private disposed = false;

  constructor(
    private readonly output: AudioOutput,
    private readonly sampleRate = 48_000,
    private readonly generator: NoiseGenerator = (color, rate, seed) =>
      createNoiseSamples({ color, sampleRate: rate, seconds: 4, seed })
  ) {
    if (!Number.isFinite(sampleRate) || sampleRate < 8000) throw new RangeError("sampleRate must be at least 8000 Hz.");
  }

  get snapshot(): AudioEngineSnapshot {
    return {
      status: this.disposed ? "disposed" : this.active.size ? "running" : "idle",
      activeLayers: [...this.active],
      masterGain: this.masterGain,
      muted: this.muted
    };
  }

  async start(color: NoiseColor): Promise<void> {
    this.assertAlive();
    if (this.active.has(color)) return;
    const samples = this.generator(color, this.sampleRate, createSeed());
    await this.output.startLayer(color, samples, this.sampleRate, { gain: 1, fadeInSeconds: 0.8 });
    this.active.add(color);
  }

  stop(color: NoiseColor, fadeOutSeconds = 0.25): void {
    if (this.disposed) return;
    this.output.stopLayer(color, fadeOutSeconds);
    this.active.delete(color);
  }

  stopAll(fadeOutSeconds = 0.25): void {
    if (this.disposed) return;
    this.output.stopAll(fadeOutSeconds);
    this.active.clear();
  }

  setLayerGain(color: NoiseColor, gain: number, rampSeconds?: number): void {
    this.assertAlive();
    if (!Number.isFinite(gain)) throw new RangeError("Layer gain must be finite.");
    this.output.setLayerGain(color, Math.min(1, Math.max(0, gain)), rampSeconds);
  }

  setMasterGain(gain: number, rampSeconds?: number): void {
    this.assertAlive();
    if (!Number.isFinite(gain)) throw new RangeError("Master gain must be finite.");
    this.masterGain = Math.min(0.7, Math.max(0, gain));
    this.output.setMasterGain(this.masterGain, rampSeconds);
  }

  setMuted(muted: boolean): void {
    this.assertAlive();
    this.muted = muted;
    this.output.setMuted(muted);
  }

  async resume(): Promise<void> { this.assertAlive(); await this.output.resume(); }
  async suspend(): Promise<void> { this.assertAlive(); await this.output.suspend(); }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.active.clear();
    await this.output.dispose();
  }

  private assertAlive(): void {
    if (this.disposed) throw new Error("Sound engine has been disposed.");
  }
}
