import { createNoiseSamples, type NoiseColor } from "../../audio/noise";
import { createProceduralSourceSamples, validateProceduralSourceOptions, type ProceduralSourceOptions } from "./ProceduralSources";
import type {
  AudioCompressorSettings,
  AudioEngineSnapshot,
  AudioEqualizerSettings,
  AudioLayerId,
  AudioOutput,
  AutomationLane,
  AutomationPoint,
  LayerFilterSettings,
  LayerEffect,
  LayerStartOptions,
  TEngineEvent
} from "./AudioOutput";

export interface NoiseGenerator {
  (color: NoiseColor, sampleRate: number, seed: number, seconds: number): Float32Array;
}

export interface TEngineOptions {
  sampleRate?: number;
  masterGain?: number;
  maxMasterGain?: number;
  maxLayers?: number;
  maxRetainedSamples?: number;
  fadeInSeconds?: number;
  fadeOutSeconds?: number;
  generator?: NoiseGenerator;
}

export interface TEnginePlayOptions extends LayerStartOptions {
  seed?: number;
  durationSeconds?: number;
}

export type TEngineSourceDescriptor =
  | { kind: "procedural"; options: Omit<ProceduralSourceOptions, "sampleRate"> }
  | { kind: "external-audio"; name: string };

interface TEngineLayerSourceRecord {
  samples: Float32Array;
  sampleRate: number;
  options: TEnginePlayOptions;
  descriptor?: TEngineSourceDescriptor;
}

export interface TEnginePreset {
  version?: 1;
  name?: string;
  masterGain?: number;
  muted?: boolean;
  equalizer?: Partial<AudioEqualizerSettings>;
  compressor?: Partial<AudioCompressorSettings>;
  spectralTiltDbPerOctave?: number;
  layers?: Record<AudioLayerId, { gain?: number; pan?: number; muted?: boolean; soloed?: boolean; filter?: LayerFilterSettings; effects?: LayerEffect[]; source?: TEngineSourceDescriptor }>;
}

const DEFAULT_EQUALIZER: AudioEqualizerSettings = { lowGainDb: 0, midGainDb: 0, highGainDb: 0 };
const DEFAULT_COMPRESSOR: AudioCompressorSettings = {
  threshold: -6, knee: 3, ratio: 12, attack: 0.003, release: 0.25
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new RangeError(name + " must be finite.");
}

function createSeed(): number {
  const values = new Uint32Array(1);
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) crypto.getRandomValues(values);
  else values[0] = Math.floor(Math.random() * 0xffffffff);
  return values[0] || 1;
}

/** T_Engine is a reusable audio runtime for generated noise and arbitrary PCM layers. */
export class T_Engine {
  private readonly sampleRate: number;
  private readonly maxMasterGain: number;
  private readonly maxLayers: number;
  private readonly maxRetainedSamples: number;
  private readonly defaultFadeIn: number;
  private readonly defaultFadeOut: number;
  private readonly generator: NoiseGenerator;
  private readonly active = new Map<AudioLayerId, { gain: number; pan: number }>();
  /** Persistent per-layer defaults let presets configure layers before playback. */
  private readonly layerSettings = new Map<AudioLayerId, { gain: number; pan: number }>();
  private readonly layerFilters = new Map<AudioLayerId, LayerFilterSettings>();
  private readonly layerEffects = new Map<AudioLayerId, LayerEffect[]>();
  private readonly layerSources = new Map<AudioLayerId, TEngineLayerSourceRecord>();
  private readonly externalReferences = new Map<AudioLayerId, string>();
  private readonly mutedLayers = new Set<AudioLayerId>();
  private soloedLayer: AudioLayerId | null = null;
  private readonly pending = new Map<AudioLayerId, number>();
  private readonly cancelled = new Set<number>();
  private readonly listeners = new Set<(event: TEngineEvent) => void>();
  private operation = 0;
  private masterGain: number;
  private muted = false;
  private equalizer: AudioEqualizerSettings = { ...DEFAULT_EQUALIZER };
  private compressor: AudioCompressorSettings = { ...DEFAULT_COMPRESSOR };
  private spectralTiltDbPerOctave = 0;
  private disposed = false;

  constructor(private readonly output: AudioOutput, options: TEngineOptions = {}) {
    this.sampleRate = options.sampleRate ?? 48_000;
    this.maxMasterGain = options.maxMasterGain ?? 0.7;
    this.maxLayers = options.maxLayers ?? 16;
    this.maxRetainedSamples = options.maxRetainedSamples ?? 16_000_000;
    this.defaultFadeIn = options.fadeInSeconds ?? 0.8;
    this.defaultFadeOut = options.fadeOutSeconds ?? 0.25;
    this.masterGain = options.masterGain ?? 0.22;
    this.generator = options.generator ?? ((color, rate, seed, seconds) =>
      createNoiseSamples({ color, sampleRate: rate, seconds, seed }));

    if (!Number.isFinite(this.sampleRate) || this.sampleRate < 8_000 || this.sampleRate > 192_000) {
      throw new RangeError("sampleRate must be between 8000 and 192000 Hz.");
    }
    if (!Number.isInteger(this.maxLayers) || this.maxLayers < 1 || this.maxLayers > 64) throw new RangeError("maxLayers must be an integer in [1, 64].");
    if (!Number.isInteger(this.maxRetainedSamples) || this.maxRetainedSamples < 1 || this.maxRetainedSamples > 64_000_000) throw new RangeError("maxRetainedSamples must be an integer in [1, 64000000].");
    if (!Number.isFinite(this.maxMasterGain) || this.maxMasterGain <= 0 || this.maxMasterGain > 1) {
      throw new RangeError("maxMasterGain must be in (0, 1].");
    }
    if (!Number.isFinite(this.defaultFadeIn) || this.defaultFadeIn < 0 ||
        !Number.isFinite(this.defaultFadeOut) || this.defaultFadeOut < 0) {
      throw new RangeError("Default fades must be finite and non-negative.");
    }
    assertFinite(this.masterGain, "masterGain");
    this.masterGain = clamp(this.masterGain, 0, this.maxMasterGain);
    this.output.setMasterGain(this.masterGain);
    this.output.setEqualizer?.(this.equalizer);
    this.output.setSpectralTilt?.(0);
    this.output.setCompressor?.(this.compressor);
    this.output.setLayerEndedHandler?.(id => {
      if (this.active.delete(id)) this.emit({ type: "layer-stopped", id });
    });
  }

  get layerOrder(): readonly AudioLayerId[] { return [...this.active.keys()]; }
  get retainedSampleCount(): number { return [...this.layerSources.values()].reduce((total, source) => total + source.samples.length, 0); }
  get mutedLayerIds(): readonly AudioLayerId[] { return [...this.mutedLayers]; }
  get soloedLayerId(): AudioLayerId | null { return this.soloedLayer; }

  get snapshot(): AudioEngineSnapshot {
    const outputState = this.output.getDiagnostics?.().state;
    return {
      status: this.disposed ? "disposed" : outputState === "suspended" ? "suspended" :
        this.active.size > 0 ? "running" : "idle",
      activeLayers: [...this.active.keys()],
      masterGain: this.masterGain,
      muted: this.muted,
      equalizer: { ...this.equalizer },
      compressor: { ...this.compressor }
    };
  }

  get diagnostics() {
    return this.output.getDiagnostics?.() ?? {
      state: "uninitialized" as const,
      activeLayers: this.active.size
    };
  }

  subscribe(listener: (event: TEngineEvent) => void): () => void {
    this.assertAlive();
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Start any built-in procedural source as an independently managed layer. */
  async playProceduralSource(
    id: AudioLayerId,
    options: Omit<ProceduralSourceOptions, "sampleRate">
  ): Promise<void> {
    this.assertAlive();
    this.assertLayerCapacity(id, Math.floor(this.sampleRate * options.durationSeconds));
    const sourceOptions = { ...options };
    const samples = createProceduralSourceSamples({ ...sourceOptions, sampleRate: this.sampleRate });
    const starting = this.playSamples(id, samples, this.sampleRate, {
      gain: 1,
      fadeInSeconds: this.defaultFadeIn,
      loop: true
    });
    const record = this.layerSources.get(id);
    if (record) record.descriptor = { kind: "procedural", options: sourceOptions };
    await starting;
  }

  async playNoise(color: NoiseColor, options: TEnginePlayOptions = {}): Promise<void> {
    this.assertAlive();
    const seconds = options.durationSeconds ?? 4;
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 30) {
      throw new RangeError("durationSeconds must be in (0, 30].");
    }
    const samples = this.generator(color, this.sampleRate, options.seed ?? createSeed(), seconds);
    await this.playSamples(color, samples, this.sampleRate, options);
  }

  async playSamples(
    id: AudioLayerId,
    samples: Float32Array,
    sampleRate = this.sampleRate,
    options: TEnginePlayOptions = {}
  ): Promise<void> {
    this.assertAlive();
    if (!id.trim()) throw new RangeError("A layer ID is required.");
    if (!(samples instanceof Float32Array) || samples.length === 0) {
      throw new RangeError("A non-empty Float32Array is required.");
    }
    if (!Number.isFinite(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000) {
      throw new RangeError("sampleRate must be between 8000 and 192000 Hz.");
    }
    for (let index = 0; index < samples.length; index++) {
      if (!Number.isFinite(samples[index])) throw new RangeError("PCM samples must all be finite.");
    }
    if (this.active.has(id) || this.pending.has(id)) return;
    this.assertLayerCapacity(id, samples.length);

    const saved = this.layerSettings.get(id);
    const savedFilter = this.layerFilters.get(id);
    const savedEffects = this.layerEffects.get(id);
    if (savedFilter) this.output.setLayerFilter?.(id, savedFilter, 0);
    if (savedEffects) this.output.setLayerEffects?.(id, savedEffects);
    assertFinite(options.gain ?? saved?.gain ?? 1, "Layer gain");
    assertFinite(options.pan ?? saved?.pan ?? 0, "Layer pan");
    const gain = clamp(options.gain ?? saved?.gain ?? 1, 0, 1);
    const pan = clamp(options.pan ?? saved?.pan ?? 0, -1, 1);
    const outputGain = this.isLayerAudible(id) ? gain : 0;
    const fadeInSeconds = options.fadeInSeconds ?? this.defaultFadeIn;
    if (!Number.isFinite(fadeInSeconds) || fadeInSeconds < 0) {
      throw new RangeError("fadeInSeconds must be finite and non-negative.");
    }

    this.externalReferences.delete(id);
    this.layerSources.set(id, { samples, sampleRate, options: { ...options } });
    const token = ++this.operation;
    this.pending.set(id, token);
    try {
      await this.output.startLayer(id, samples, sampleRate, {
        gain: outputGain, pan, fadeInSeconds, loop: options.loop ?? true
      });
      if (this.disposed || this.cancelled.has(token)) {
        this.output.stopLayer(id, 0.02);
        return;
      }
      this.active.set(id, { gain, pan });
      this.layerSettings.set(id, { gain, pan });
      this.emit({ type: "layer-started", id });
    } finally {
      if (this.pending.get(id) === token) this.pending.delete(id);
      this.cancelled.delete(token);
    }
  }

  async start(color: NoiseColor): Promise<void> {
    await this.playNoise(color);
  }

  stop(id: AudioLayerId, fadeOutSeconds = this.defaultFadeOut): void {
    if (this.disposed) return;
    if (!Number.isFinite(fadeOutSeconds) || fadeOutSeconds < 0) {
      throw new RangeError("fadeOutSeconds must be finite and non-negative.");
    }
    const pendingToken = this.pending.get(id);
    if (pendingToken !== undefined) this.cancelled.add(pendingToken);
    this.output.stopLayer(id, fadeOutSeconds);
    if (this.active.delete(id)) this.emit({ type: "layer-stopped", id });
  }

  stopAll(fadeOutSeconds = this.defaultFadeOut): void {
    if (this.disposed) return;
    if (!Number.isFinite(fadeOutSeconds) || fadeOutSeconds < 0) {
      throw new RangeError("fadeOutSeconds must be finite and non-negative.");
    }
    for (const token of this.pending.values()) this.cancelled.add(token);
    const ids = [...this.active.keys()];
    this.output.stopAll(fadeOutSeconds);
    this.active.clear();
    for (const id of ids) this.emit({ type: "layer-stopped", id });
  }

  setLayerGain(id: AudioLayerId, gain: number, rampSeconds = 0.04): void {
    this.assertAlive();
    assertFinite(gain, "Layer gain");
    assertFinite(rampSeconds, "rampSeconds");
    if (rampSeconds < 0) throw new RangeError("rampSeconds must be non-negative.");
    const value = clamp(gain, 0, 1);
    const state = this.active.get(id) ?? this.layerSettings.get(id) ?? { gain: 1, pan: 0 };
    state.gain = value;
    this.layerSettings.set(id, state);
    if (this.active.has(id)) this.active.set(id, state);
    this.output.setLayerGain(id, this.isLayerAudible(id) ? value : 0, rampSeconds);
    this.emit({ type: "settings-changed" });
  }

  setLayerPan(id: AudioLayerId, pan: number, rampSeconds = 0.04): void {
    this.assertAlive();
    assertFinite(pan, "Layer pan");
    assertFinite(rampSeconds, "rampSeconds");
    if (rampSeconds < 0) throw new RangeError("rampSeconds must be non-negative.");
    const value = clamp(pan, -1, 1);
    const state = this.active.get(id) ?? this.layerSettings.get(id) ?? { gain: 1, pan: 0 };
    state.pan = value;
    this.layerSettings.set(id, state);
    if (this.active.has(id)) this.active.set(id, state);
    this.output.setLayerPan?.(id, value, rampSeconds);
    this.emit({ type: "settings-changed" });
  }

  scheduleLayerGain(id: AudioLayerId, points: readonly AutomationPoint[]): void {
    this.assertAlive();
    if (!this.active.has(id)) throw new Error("Gain automation requires an active layer.");
    this.validateAutomationPoints(points, 0, 1);
    if (!this.output.scheduleLayerGain) throw new Error("The current audio output does not support scheduled gain automation.");
    this.output.scheduleLayerGain(id, points);
  }

  scheduleLayerPan(id: AudioLayerId, points: readonly AutomationPoint[]): void {
    this.assertAlive();
    if (!this.active.has(id)) throw new Error("Pan automation requires an active layer.");
    this.validateAutomationPoints(points, -1, 1);
    if (!this.output.scheduleLayerPan) throw new Error("The current audio output does not support scheduled pan automation.");
    this.output.scheduleLayerPan(id, points);
  }

  scheduleLayerGainLane(id: AudioLayerId, lane: AutomationLane): void {
    if (!this.active.has(id)) throw new Error("Gain automation requires an active layer.");
    if (!this.output.scheduleLayerGainLane) throw new Error("The current audio output does not support automation lanes.");
    this.output.scheduleLayerGainLane(id, lane);
  }

  scheduleLayerPanLane(id: AudioLayerId, lane: AutomationLane): void {
    if (!this.active.has(id)) throw new Error("Pan automation requires an active layer.");
    if (!this.output.scheduleLayerPanLane) throw new Error("The current audio output does not support automation lanes.");
    this.output.scheduleLayerPanLane(id, lane);
  }

  cancelLayerAutomation(id: AudioLayerId): void {
    this.assertAlive();
    this.output.cancelLayerAutomation?.(id);
  }

  private validateAutomationPoints(points: readonly AutomationPoint[], min: number, max: number): void {
    if (!Array.isArray(points) || points.length < 1 || points.length > 256) {
      throw new RangeError("Automation requires between 1 and 256 points.");
    }
    let previousTime = -1;
    for (const point of points) {
      if (!Number.isFinite(point.timeSeconds) || point.timeSeconds < 0 ||
          point.timeSeconds > 3600 || point.timeSeconds <= previousTime ||
          !Number.isFinite(point.value) || point.value < min || point.value > max ||
          !["step", "linear", "exponential", undefined].includes(point.curve)) {
        throw new RangeError("Invalid automation point.");
      }
      previousTime = point.timeSeconds;
    }
  }

  registerExternalSource(id: AudioLayerId, name: string): void {
    this.assertAlive();
    if (!id.trim() || !name.trim() || name.length > 255) throw new RangeError("External source ID and name must be non-empty; name limit is 255 characters.");
    const record = this.layerSources.get(id);
    if (!record) throw new Error("The layer must be loaded before registering its external source reference.");
    record.descriptor = { kind: "external-audio", name };
    this.externalReferences.set(id, name);
  }

  setLayerMute(id: AudioLayerId, muted: boolean, rampSeconds = 0.04): void {
    this.assertAlive();
    if (!id.trim() || !Number.isFinite(rampSeconds) || rampSeconds < 0) throw new RangeError("Invalid layer mute target or ramp.");
    if (muted) this.mutedLayers.add(id); else this.mutedLayers.delete(id);
    const gain = this.layerSettings.get(id)?.gain ?? 1;
    this.output.setLayerGain(id, this.isLayerAudible(id) ? gain : 0, rampSeconds);
    this.emit({ type: "settings-changed" });
  }

  setSoloLayer(id: AudioLayerId | null, rampSeconds = 0.04): void {
    this.assertAlive();
    if (id !== null && !id.trim()) throw new RangeError("Solo layer ID cannot be empty.");
    if (!Number.isFinite(rampSeconds) || rampSeconds < 0) throw new RangeError("Solo ramp must be finite and non-negative.");
    this.soloedLayer = id;
    for (const [layerId, settings] of this.active) {
      this.output.setLayerGain(layerId, this.isLayerAudible(layerId) ? settings.gain : 0, rampSeconds);
    }
    this.emit({ type: "settings-changed" });
  }

  async duplicateLayer(sourceId: AudioLayerId, targetId: AudioLayerId): Promise<void> {
    this.assertAlive();
    if (!targetId.trim() || sourceId === targetId || this.layerSources.has(targetId) ||
        this.active.has(targetId) || this.pending.has(targetId)) throw new RangeError("Duplicate layer target must be a new non-empty ID.");
    const source = this.layerSources.get(sourceId);
    if (!source) throw new Error("The source layer has no retained PCM to duplicate.");
    this.assertLayerCapacity(targetId, source.samples.length);
    const settings = this.layerSettings.get(sourceId);
    const filter = this.layerFilters.get(sourceId);
    const effects = this.layerEffects.get(sourceId);
    const descriptor = source.descriptor;
    if (settings) {
      this.setLayerGain(targetId, settings.gain);
      this.setLayerPan(targetId, settings.pan);
    }
    if (filter) this.setLayerFilter(targetId, filter, 0);
    if (effects) this.setLayerEffects(targetId, effects);
    const starting = this.playSamples(targetId, source.samples, source.sampleRate, {
      ...source.options, gain: settings?.gain ?? 1, pan: settings?.pan ?? 0
    });
    const targetRecord = this.layerSources.get(targetId);
    if (targetRecord && descriptor) targetRecord.descriptor = descriptor.kind === "procedural"
      ? { kind: "procedural", options: { ...descriptor.options } } : { ...descriptor };
    if (descriptor?.kind === "external-audio") this.externalReferences.set(targetId, descriptor.name);
    await starting;
  }

  async renameLayer(sourceId: AudioLayerId, targetId: AudioLayerId): Promise<void> {
    this.assertAlive();
    if (!targetId.trim() || sourceId === targetId || this.layerSources.has(targetId) ||
        this.active.has(targetId) || this.pending.has(targetId)) throw new RangeError("Rename target must be a new non-empty ID.");
    await this.duplicateLayer(sourceId, targetId);
    this.removeLayer(sourceId);
  }

  removeLayer(id: AudioLayerId, fadeOutSeconds = this.defaultFadeOut): void {
    this.assertAlive();
    this.stop(id, fadeOutSeconds);
    this.layerSources.delete(id);
    this.externalReferences.delete(id);
    this.layerSettings.delete(id);
    this.layerFilters.delete(id);
    this.layerEffects.delete(id);
    this.mutedLayers.delete(id);
    this.output.clearLayerFilter?.(id);
    this.output.clearLayerEffects?.(id);
    if (this.soloedLayer === id) this.setSoloLayer(null);
  }

  moveLayer(id: AudioLayerId, targetIndex: number): void {
    this.assertAlive();
    const entries = [...this.active.entries()];
    const currentIndex = entries.findIndex(([layerId]) => layerId === id);
    if (currentIndex < 0) throw new Error("Only active layers can be reordered.");
    if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= entries.length) {
      throw new RangeError("Layer order index is out of range.");
    }
    const [entry] = entries.splice(currentIndex, 1);
    entries.splice(targetIndex, 0, entry);
    this.active.clear();
    for (const [layerId, settings] of entries) this.active.set(layerId, settings);
    this.emit({ type: "settings-changed" });
  }

  private assertLayerCapacity(id: AudioLayerId, incomingSamples: number): void {
    if (!Number.isInteger(incomingSamples) || incomingSamples < 1) throw new RangeError("Layer PCM sample count must be a positive integer.");
    const replacing = this.layerSources.get(id)?.samples.length ?? 0;
    if (!this.layerSources.has(id) && this.layerSources.size >= this.maxLayers) {
      throw new RangeError("The engine layer limit has been reached. Remove an existing layer to free a slot.");
    }
    if (this.retainedSampleCount - replacing + incomingSamples > this.maxRetainedSamples) {
      throw new RangeError("The engine PCM memory budget has been reached. Remove layers or use shorter audio.");
    }
  }

  private isLayerAudible(id: AudioLayerId): boolean {
    return !this.mutedLayers.has(id) && (this.soloedLayer === null || this.soloedLayer === id);
  }

  setLayerEffects(id: AudioLayerId, effects: readonly LayerEffect[]): void {
    this.assertAlive();
    if (!id.trim()) throw new RangeError("A layer ID is required.");
    this.validateLayerEffects(effects);
    const value = effects.map(effect => ({ ...effect }));
    this.layerEffects.set(id, value);
    this.output.setLayerEffects?.(id, value);
    this.emit({ type: "settings-changed" });
  }

  private validateLayerEffects(effects: readonly LayerEffect[]): void {
    if (!Array.isArray(effects) || effects.length > 8) throw new RangeError("A layer can contain at most 8 effects.");
    const ids = new Set<string>();
    for (const effect of effects) {
      if (!effect || typeof effect.id !== "string" || !effect.id.trim() || effect.id.length > 64 || ids.has(effect.id)) {
        throw new RangeError("Effect IDs must be unique, non-empty strings up to 64 characters.");
      }
      ids.add(effect.id);
      if (effect.enabled !== undefined && typeof effect.enabled !== "boolean") throw new TypeError("Effect enabled flag must be boolean.");
      const range = (value: number, min: number, max: number, label: string) => {
        if (!Number.isFinite(value) || value < min || value > max) throw new RangeError("Invalid " + label + " effect parameter.");
      };
      if (effect.type === "delay") {
        range(effect.timeSeconds, 0.01, 2, "delay time");
        range(effect.feedback, 0, 0.85, "delay feedback");
        range(effect.mix, 0, 1, "delay mix");
      } else if (effect.type === "chorus") {
        range(effect.rateHz, 0.05, 8, "chorus rate");
        range(effect.depth, 0, 0.02, "chorus depth");
        range(effect.delayMs, 5, 40, "chorus delay");
      } else if (effect.type === "tremolo") {
        range(effect.rateHz, 0.05, 20, "tremolo rate");
        range(effect.depth, 0, 1, "tremolo depth");
      } else if (effect.type === "saturation") {
        range(effect.amount, 0, 1, "saturation amount");
      } else if (effect.type === "reverb") {
        range(effect.decaySeconds, 0.1, 8, "reverb decay");
        range(effect.mix, 0, 1, "reverb mix");
      } else {
        throw new RangeError("Unsupported layer effect type.");
      }
    }
  }

  /** Configure a per-layer filter, including before the layer is started. */
  setLayerFilter(id: AudioLayerId, settings: LayerFilterSettings, rampSeconds = 0.08): void {
    this.assertAlive();
    if (!id.trim()) throw new RangeError("A layer ID is required.");
    if (!["lowpass", "highpass", "bandpass", "notch", "allpass"].includes(settings.type) ||
        !Number.isFinite(settings.frequencyHz) || !Number.isFinite(settings.resonanceQ) ||
        !Number.isFinite(rampSeconds) || rampSeconds < 0 ||
        settings.frequencyHz < 20 || settings.frequencyHz > 20_000 ||
        settings.resonanceQ < 0.0001 || settings.resonanceQ > 24) {
      throw new RangeError("Invalid layer filter settings.");
    }
    const value = { ...settings };
    this.layerFilters.set(id, value);
    this.output.setLayerFilter?.(id, value, rampSeconds);
    this.emit({ type: "settings-changed" });
  }

  setMasterGain(gain: number, rampSeconds = 0.04): void {
    this.assertAlive();
    assertFinite(gain, "Master gain");
    assertFinite(rampSeconds, "rampSeconds");
    if (rampSeconds < 0) throw new RangeError("rampSeconds must be non-negative.");
    this.masterGain = clamp(gain, 0, this.maxMasterGain);
    this.output.setMasterGain(this.masterGain, rampSeconds);
    this.emit({ type: "settings-changed" });
  }

  setMuted(muted: boolean): void {
    this.assertAlive();
    this.muted = muted;
    this.output.setMuted(muted);
    this.emit({ type: "settings-changed" });
  }

  setEqualizer(settings: Partial<AudioEqualizerSettings>, rampSeconds = 0.08): void {
    this.assertAlive();
    assertFinite(rampSeconds, "rampSeconds");
    if (rampSeconds < 0) throw new RangeError("rampSeconds must be non-negative.");
    const next = { ...this.equalizer, ...settings };
    for (const [key, value] of Object.entries(next)) assertFinite(value, key);
    this.equalizer = {
      lowGainDb: clamp(next.lowGainDb, -12, 12),
      midGainDb: clamp(next.midGainDb, -12, 12),
      highGainDb: clamp(next.highGainDb, -12, 12)
    };
    this.output.setEqualizer?.(this.equalizer, rampSeconds);
    this.emit({ type: "settings-changed" });
  }

  /** Positive values brighten the upper spectrum; negative values darken it. Range: ±6 dB/octave. */
  setSpectralTilt(dbPerOctave: number, rampSeconds = 0.12): void {
    this.assertAlive();
    assertFinite(dbPerOctave, "dbPerOctave");
    assertFinite(rampSeconds, "rampSeconds");
    if (rampSeconds < 0) throw new RangeError("rampSeconds must be non-negative.");
    this.spectralTiltDbPerOctave = clamp(dbPerOctave, -6, 6);
    this.output.setSpectralTilt?.(this.spectralTiltDbPerOctave, rampSeconds);
    this.emit({ type: "settings-changed" });
  }

  createPreset(name = "Custom scene"): TEnginePreset {
    this.assertAlive();
    const layers: NonNullable<TEnginePreset["layers"]> = {};
    const ids = new Set([...this.layerSettings.keys(), ...this.layerFilters.keys(), ...this.layerEffects.keys(), ...this.externalReferences.keys(), ...this.mutedLayers, ...(this.soloedLayer ? [this.soloedLayer] : [])]);
    for (const id of ids) {
      const settings = this.layerSettings.get(id);
      const filter = this.layerFilters.get(id);
      const effects = this.layerEffects.get(id);
      const source = this.layerSources.get(id)?.descriptor ?? (this.externalReferences.has(id) ? { kind: "external-audio" as const, name: this.externalReferences.get(id)! } : undefined);
      layers[id] = {
        ...(settings ? { gain: settings.gain, pan: settings.pan } : {}),
        ...(this.mutedLayers.has(id) ? { muted: true } : {}),
        ...(this.soloedLayer === id ? { soloed: true } : {}),
        ...(filter ? { filter: { ...filter } } : {}),
        ...(effects ? { effects: effects.map(effect => ({ ...effect })) } : {}),
        ...(source ? { source: source.kind === "procedural" ? { kind: "procedural", options: { ...source.options } } : { ...source } } : {})
      };
    }
    return {
      version: 1, name: name.slice(0, 80), masterGain: this.masterGain, muted: this.muted,
      equalizer: { ...this.equalizer }, compressor: { ...this.compressor },
      spectralTiltDbPerOctave: this.spectralTiltDbPerOctave, layers
    };
  }

  exportPreset(name = "Custom scene"): string {
    return JSON.stringify(this.createPreset(name), null, 2);
  }

  importPreset(serialized: string): void {
    this.assertAlive();
    if (typeof serialized !== "string" || serialized.length > 65_536) {
      throw new RangeError("Preset must be a JSON string no larger than 64 KiB.");
    }
    let parsed: unknown;
    try { parsed = JSON.parse(serialized); }
    catch { throw new TypeError("Preset is not valid JSON."); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new TypeError("Preset must be a JSON object.");
    }
    if ((parsed as { version?: unknown }).version !== 1) throw new RangeError("Preset version 1 is required.");
    this.validatePreset(parsed as TEnginePreset, true);
    this.applyPreset(parsed as TEnginePreset);
  }

  async importScene(serialized: string): Promise<{ restoredLayers: string[]; missingExternalAssets: string[] }> {
    this.assertAlive();
    if (typeof serialized !== "string" || serialized.length > 65_536) throw new RangeError("Scene must be a JSON string no larger than 64 KiB.");
    let parsed: unknown;
    try { parsed = JSON.parse(serialized); } catch { throw new TypeError("Scene is not valid JSON."); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || (parsed as { version?: unknown }).version !== 1) {
      throw new RangeError("A version-1 scene object is required.");
    }
    const scene = parsed as TEnginePreset;
    this.validatePreset(scene, true);
    const sceneLayers = scene.layers ?? {};
    const existingIds = new Set([...this.layerSources.keys(), ...this.externalReferences.keys(), ...this.layerSettings.keys(), ...this.layerFilters.keys(), ...this.layerEffects.keys()]);
    for (const id of existingIds) this.removeLayer(id, 0);
    this.applyPreset(scene);
    const restoredLayers: string[] = [];
    const missingExternalAssets: string[] = [];
    for (const [id, settings] of Object.entries(sceneLayers)) {
      if (settings.source?.kind === "procedural") {
        await this.playProceduralSource(id, settings.source.options);
        restoredLayers.push(id);
      } else if (settings.source?.kind === "external-audio") {
        this.externalReferences.set(id, settings.source.name);
        missingExternalAssets.push(settings.source.name);
      }
    }
    return { restoredLayers, missingExternalAssets };
  }

  applyPreset(preset: TEnginePreset): void {
    this.assertAlive();
    this.validatePreset(preset);
    this.setSoloLayer(null);
    if (preset.masterGain !== undefined) this.setMasterGain(preset.masterGain);
    if (preset.muted !== undefined) this.setMuted(preset.muted);
    if (preset.equalizer) this.setEqualizer(preset.equalizer);
    if (preset.compressor) this.setCompressor(preset.compressor);
    if (preset.spectralTiltDbPerOctave !== undefined) this.setSpectralTilt(preset.spectralTiltDbPerOctave);
    for (const [id, settings] of Object.entries(preset.layers ?? {})) {
      if (settings.gain !== undefined) this.setLayerGain(id, settings.gain);
      if (settings.pan !== undefined) this.setLayerPan(id, settings.pan);
      if (settings.muted !== undefined) this.setLayerMute(id, settings.muted);
      if (settings.soloed) this.setSoloLayer(id);
      if (settings.filter !== undefined) this.setLayerFilter(id, settings.filter);
      if (settings.effects !== undefined) this.setLayerEffects(id, settings.effects);
    }
  }

  private validatePreset(preset: TEnginePreset, strict = false): void {
    if (preset.version !== undefined && preset.version !== 1) throw new RangeError("Unsupported preset version.");
    if (preset.name !== undefined && (typeof preset.name !== "string" || preset.name.length > 80)) throw new RangeError("Preset name must be at most 80 characters.");
    if (preset.muted !== undefined && typeof preset.muted !== "boolean") throw new TypeError("Preset muted flag must be boolean.");
    const finiteRange = (value: number | undefined, label: string, min: number, max: number) => {
      if (value !== undefined && (!Number.isFinite(value) || (strict && (value < min || value > max)))) throw new RangeError("Invalid preset " + label + ".");
    };
    finiteRange(preset.masterGain, "master gain", 0, this.maxMasterGain);
    finiteRange(preset.spectralTiltDbPerOctave, "spectral tilt", -6, 6);
    if (preset.equalizer) {
      finiteRange(preset.equalizer.lowGainDb, "low EQ", -12, 12);
      finiteRange(preset.equalizer.midGainDb, "mid EQ", -12, 12);
      finiteRange(preset.equalizer.highGainDb, "high EQ", -12, 12);
    }
    if (preset.compressor) {
      finiteRange(preset.compressor.threshold, "compressor threshold", -60, 0);
      finiteRange(preset.compressor.knee, "compressor knee", 0, 40);
      finiteRange(preset.compressor.ratio, "compressor ratio", 1, 20);
      finiteRange(preset.compressor.attack, "compressor attack", 0.001, 1);
      finiteRange(preset.compressor.release, "compressor release", 0.01, 2);
    }
    let soloedCount = 0;
    for (const [id, settings] of Object.entries(preset.layers ?? {})) {
      if (!id.trim() || id.length > 120 || !settings || typeof settings !== "object") throw new RangeError("Invalid preset layer ID or settings.");
      if (settings.muted !== undefined && typeof settings.muted !== "boolean") throw new TypeError("Preset layer mute flag must be boolean.");
      if (settings.soloed !== undefined && typeof settings.soloed !== "boolean") throw new TypeError("Preset layer solo flag must be boolean.");
      if (settings.soloed) soloedCount++;
      finiteRange(settings.gain, "layer gain", 0, 1);
      finiteRange(settings.pan, "layer pan", -1, 1);
      if (settings.effects) this.validateLayerEffects(settings.effects);
      if (settings.source) {
        if (settings.source.kind === "procedural") validateProceduralSourceOptions({ ...settings.source.options, sampleRate: this.sampleRate });
        else if (settings.source.kind !== "external-audio" || typeof settings.source.name !== "string" || !settings.source.name.trim() || settings.source.name.length > 255) {
          throw new RangeError("Invalid external audio source reference.");
        }
      }
      if (settings.filter) {
        const filter = settings.filter;
        if (!["lowpass", "highpass", "bandpass", "notch", "allpass"].includes(filter.type) ||
            !Number.isFinite(filter.frequencyHz) || filter.frequencyHz < 20 || filter.frequencyHz > 20_000 ||
            !Number.isFinite(filter.resonanceQ) || filter.resonanceQ < 0.0001 || filter.resonanceQ > 24) {
          throw new RangeError("Invalid preset layer filter.");
        }
      }
    }
    if (soloedCount > 1) throw new RangeError("A scene may solo only one layer.");
    if (strict) {
      const procedural = Object.values(preset.layers ?? {}).filter(settings => settings.source?.kind === "procedural");
      if (procedural.length > this.maxLayers) throw new RangeError("Scene exceeds the engine layer limit.");
      const requiredSamples = procedural.reduce((total, settings) => total + Math.floor(this.sampleRate * (settings.source as Extract<TEngineSourceDescriptor, { kind: "procedural" }>).options.durationSeconds), 0);
      if (requiredSamples > this.maxRetainedSamples) throw new RangeError("Scene exceeds the engine PCM memory budget.");
    }
  }

  setCompressor(settings: Partial<AudioCompressorSettings>): void {
    this.assertAlive();
    const next = { ...this.compressor, ...settings };
    for (const [key, value] of Object.entries(next)) assertFinite(value, key);
    this.compressor = {
      threshold: clamp(next.threshold, -60, 0),
      knee: clamp(next.knee, 0, 40),
      ratio: clamp(next.ratio, 1, 20),
      attack: clamp(next.attack, 0.001, 1),
      release: clamp(next.release, 0.01, 2)
    };
    this.output.setCompressor?.(this.compressor);
    this.emit({ type: "settings-changed" });
  }

  crossfade(from: AudioLayerId, to: AudioLayerId, seconds = 1): void {
    this.assertAlive();
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError("Crossfade duration must be non-negative.");
    if (!this.active.has(from) || !this.active.has(to)) {
      throw new Error("Both crossfade layers must already be active.");
    }
    this.setLayerGain(to, 1, seconds);
    this.stop(from, seconds);
  }

  async resume(): Promise<void> {
    this.assertAlive();
    await this.output.resume();
    this.emit({ type: "settings-changed" });
  }

  async suspend(): Promise<void> {
    this.assertAlive();
    await this.output.suspend();
    this.emit({ type: "settings-changed" });
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    for (const token of this.pending.values()) this.cancelled.add(token);
    this.active.clear();
    this.layerSettings.clear();
    this.layerFilters.clear();
    this.layerEffects.clear();
    this.layerSources.clear();
    this.externalReferences.clear();
    this.mutedLayers.clear();
    this.soloedLayer = null;
    await this.output.dispose();
    this.emit({ type: "disposed" });
    this.listeners.clear();
  }

  private emit(event: { type: "layer-started" | "layer-stopped"; id: AudioLayerId } | { type: "settings-changed" | "disposed" }): void {
    const complete = { ...event, snapshot: this.snapshot } as TEngineEvent;
    for (const listener of this.listeners) listener(complete);
  }

  private assertAlive(): void {
    if (this.disposed) throw new Error("T_Engine has been disposed.");
  }
}
