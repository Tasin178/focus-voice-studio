import type { NoiseColor } from "../../audio/noise";

export type AudioLayerId = string;

export type LayerFilterType = "lowpass" | "highpass" | "bandpass" | "notch" | "allpass";

export interface LayerFilterSettings {
  type: LayerFilterType;
  frequencyHz: number;
  resonanceQ: number;
}

export type AutomationCurve = "step" | "linear" | "exponential";

export interface AutomationPoint {
  /** Seconds relative to the AudioContext clock at scheduling time. */
  timeSeconds: number;
  value: number;
  curve?: AutomationCurve;
}

export interface AutomationLanePoint {
  /** Position in seconds or beats, according to the containing lane timebase. */
  position: number;
  value: number;
  curve?: AutomationCurve;
}

export interface AutomationLane {
  points: readonly AutomationLanePoint[];
  timebase: "seconds" | "beats";
  /** Required for beat-based lanes. */
  tempoBpm?: number;
  /** Finite repetition count. Infinite scheduling is intentionally unsupported. */
  loopCount?: number;
}

export type LayerEffect =
  | { id: string; type: "delay"; timeSeconds: number; feedback: number; mix: number; enabled?: boolean }
  | { id: string; type: "chorus"; rateHz: number; depth: number; delayMs: number; enabled?: boolean }
  | { id: string; type: "tremolo"; rateHz: number; depth: number; enabled?: boolean }
  | { id: string; type: "saturation"; amount: number; enabled?: boolean }
  | { id: string; type: "reverb"; decaySeconds: number; mix: number; enabled?: boolean };

export interface LayerStartOptions {
  gain?: number;
  fadeInSeconds?: number;
  pan?: number;
  loop?: boolean;
}

export interface AudioEqualizerSettings {
  lowGainDb: number;
  midGainDb: number;
  highGainDb: number;
}

export interface AudioCompressorSettings {
  threshold: number;
  knee: number;
  ratio: number;
  attack: number;
  release: number;
}

export interface AudioOutputDiagnostics {
  state: "uninitialized" | "running" | "suspended" | "closed";
  sampleRate?: number;
  currentTime?: number;
  baseLatency?: number;
  outputLatency?: number;
  /** Linear peak and RMS amplitudes from the live master output, when supported. */
  peakLevel?: number;
  rmsLevel?: number;
  /** 24 logarithmically grouped spectrum magnitudes normalized to [0, 1]. */
  spectrum?: number[];
  activeLayers: number;
}

export interface AudioOutput {
  startLayer(id: AudioLayerId, samples: Float32Array, sampleRate: number, options?: LayerStartOptions): Promise<void>;
  setLayerGain(id: AudioLayerId, gain: number, rampSeconds?: number): void;
  setLayerPan?(id: AudioLayerId, pan: number, rampSeconds?: number): void;
  /** Persist and apply a per-layer filter; settings may be supplied before playback. */
  setLayerFilter?(id: AudioLayerId, settings: LayerFilterSettings, rampSeconds?: number): void;
  clearLayerFilter?(id: AudioLayerId): void;
  setLayerEffects?(id: AudioLayerId, effects: readonly LayerEffect[]): void;
  clearLayerEffects?(id: AudioLayerId): void;
  scheduleLayerGain?(id: AudioLayerId, points: readonly AutomationPoint[]): void;
  scheduleLayerPan?(id: AudioLayerId, points: readonly AutomationPoint[]): void;
  scheduleLayerGainLane?(id: AudioLayerId, lane: AutomationLane): void;
  scheduleLayerPanLane?(id: AudioLayerId, lane: AutomationLane): void;
  cancelLayerAutomation?(id: AudioLayerId): void;
  stopLayer(id: AudioLayerId, fadeOutSeconds?: number): void;
  stopAll(fadeOutSeconds?: number): void;
  setMasterGain(gain: number, rampSeconds?: number): void;
  setMuted(muted: boolean): void;
  setEqualizer?(settings: AudioEqualizerSettings, rampSeconds?: number): void;
  /** Applies a broad, pivoted tonal tilt in dB/octave around 1 kHz. */
  setSpectralTilt?(dbPerOctave: number, rampSeconds?: number): void;
  setCompressor?(settings: AudioCompressorSettings): void;
  getDiagnostics?(): AudioOutputDiagnostics;
  setLayerEndedHandler?(handler: (id: AudioLayerId) => void): void;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  dispose(): Promise<void>;
}

export type AudioEngineStatus = "idle" | "running" | "suspended" | "disposed";

export interface AudioEngineSnapshot {
  status: AudioEngineStatus;
  activeLayers: readonly AudioLayerId[];
  masterGain: number;
  muted: boolean;
  equalizer: AudioEqualizerSettings;
  compressor: AudioCompressorSettings;
}

export type TEngineEvent =
  | { type: "layer-started"; id: AudioLayerId; snapshot: AudioEngineSnapshot }
  | { type: "layer-stopped"; id: AudioLayerId; snapshot: AudioEngineSnapshot }
  | { type: "settings-changed"; snapshot: AudioEngineSnapshot }
  | { type: "disposed"; snapshot: AudioEngineSnapshot };

export type NoiseLayerId = NoiseColor;
