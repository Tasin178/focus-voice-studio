import { T_Engine, type NoiseGenerator } from "./T_Engine";
import type { AudioOutput } from "./AudioOutput";

/** Compatibility facade for the original API; new integrations should use T_Engine. */
export class SoundEngine extends T_Engine {
  constructor(output: AudioOutput, sampleRate = 48_000, generator?: NoiseGenerator) {
    super(output, { sampleRate, ...(generator ? { generator } : {}) });
  }
}

export type { NoiseGenerator } from "./T_Engine";
