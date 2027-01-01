import type { NoiseColor } from "../../audio/noise";

export interface LayerStartOptions {
  gain?: number;
  fadeInSeconds?: number;
}

export interface AudioOutput {
  startLayer(id: NoiseColor, samples: Float32Array, sampleRate: number, options?: LayerStartOptions): Promise<void>;
  setLayerGain(id: NoiseColor, gain: number, rampSeconds?: number): void;
  stopLayer(id: NoiseColor, fadeOutSeconds?: number): void;
  stopAll(fadeOutSeconds?: number): void;
  setMasterGain(gain: number, rampSeconds?: number): void;
  setMuted(muted: boolean): void;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  dispose(): Promise<void>;
}

export type AudioEngineStatus = "idle" | "running" | "suspended" | "disposed";

export interface AudioEngineSnapshot {
  status: AudioEngineStatus;
  activeLayers: readonly NoiseColor[];
  masterGain: number;
  muted: boolean;
}
