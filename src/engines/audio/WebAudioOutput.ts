import type { AudioCompressorSettings, AudioEqualizerSettings, AudioLayerId, AudioOutput, AudioOutputDiagnostics, AutomationPoint, LayerFilterSettings, LayerStartOptions } from "./AudioOutput";
interface LayerNodes { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; panner: StereoPannerNode; generation: number; }
type AudioContextFactory = () => AudioContext;
const DEFAULT_EQUALIZER: AudioEqualizerSettings = { lowGainDb: 0, midGainDb: 0, highGainDb: 0 };
const DEFAULT_COMPRESSOR: AudioCompressorSettings = { threshold: -6, knee: 3, ratio: 12, attack: 0.003, release: 0.25 };
function clamp(value: number, min: number, max: number): number { return Math.min(max, Math.max(min, value)); }

/** Browser adapter with per-layer gain/pan and a configurable master DSP chain. */
export class WebAudioOutput implements AudioOutput {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private tiltLowShelf: BiquadFilterNode | null = null;
  private tiltHighShelf: BiquadFilterNode | null = null;
  private lowShelf: BiquadFilterNode | null = null;
  private midPeak: BiquadFilterNode | null = null;
  private highShelf: BiquadFilterNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private layers = new Map<AudioLayerId, LayerNodes>();
  private layerFilters = new Map<AudioLayerId, LayerFilterSettings>();
  private generation = 0;
  private masterGain = 0.22;
  private muted = false;
  private equalizer: AudioEqualizerSettings = { ...DEFAULT_EQUALIZER };
  private compressor: AudioCompressorSettings = { ...DEFAULT_COMPRESSOR };
  private spectralTiltDbPerOctave = 0;
  private disposed = false;
  private layerEndedHandler: ((id: AudioLayerId) => void) | null = null;
  constructor(private readonly createContext: AudioContextFactory = () => new AudioContext()) {}

  private async ensureContext(): Promise<AudioContext> {
    if (this.disposed) throw new Error("Audio output has been disposed.");
    if (!this.context) {
      const context = this.createContext();
      const master = context.createGain();
      const tiltLowShelf = context.createBiquadFilter();
      const tiltHighShelf = context.createBiquadFilter();
      const lowShelf = context.createBiquadFilter();
      const midPeak = context.createBiquadFilter();
      const highShelf = context.createBiquadFilter();
      const limiter = context.createDynamicsCompressor();
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      // Pivoted tilt: 1 kHz nominal pivot, shelves at 250 Hz and 4 kHz.
      tiltLowShelf.type = "lowshelf"; tiltLowShelf.frequency.value = 250;
      tiltHighShelf.type = "highshelf"; tiltHighShelf.frequency.value = 4_000;
      lowShelf.type = "lowshelf"; lowShelf.frequency.value = 250;
      midPeak.type = "peaking"; midPeak.frequency.value = 1_000; midPeak.Q.value = 0.8;
      highShelf.type = "highshelf"; highShelf.frequency.value = 4_000;
      this.configureCompressorNode(limiter, this.compressor);
      master.gain.value = this.muted ? 0 : this.masterGain;
      master.connect(tiltLowShelf); tiltLowShelf.connect(tiltHighShelf);
      tiltHighShelf.connect(lowShelf); lowShelf.connect(midPeak);
      midPeak.connect(highShelf); highShelf.connect(limiter); limiter.connect(analyser); analyser.connect(context.destination);
      this.context = context; this.master = master;
      this.tiltLowShelf = tiltLowShelf; this.tiltHighShelf = tiltHighShelf;
      this.lowShelf = lowShelf; this.midPeak = midPeak; this.highShelf = highShelf; this.limiter = limiter; this.analyser = analyser;
      this.applyEqualizer(this.equalizer, 0);
      this.applySpectralTilt(this.spectralTiltDbPerOctave, 0);
    }
    if (this.context.state !== "running") await this.context.resume();
    return this.context;
  }

  async startLayer(id: AudioLayerId, samples: Float32Array, sampleRate: number, options: LayerStartOptions = {}): Promise<void> {
    if (this.layers.has(id)) return;
    if (samples.length === 0 || !Number.isFinite(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000) throw new RangeError("A non-empty audio buffer and valid sample rate are required.");
    if (!Number.isFinite(options.gain ?? 1) || !Number.isFinite(options.pan ?? 0) || !Number.isFinite(options.fadeInSeconds ?? 0.8) || (options.fadeInSeconds ?? 0.8) < 0) throw new RangeError("Layer gain, pan, and fade values must be finite and fade must be non-negative.");
    const context = await this.ensureContext();
    if (this.disposed) throw new Error("Audio output has been disposed.");
    if (this.layers.has(id)) return;
    for (let index = 0; index < samples.length; index++) if (!Number.isFinite(samples[index])) throw new RangeError("Audio samples must all be finite.");
    const buffer = context.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(new Float32Array(samples), 0);
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain(), panner = context.createStereoPanner();
    const filterSettings = this.layerFilters.get(id) ?? { type: "allpass" as const, frequencyHz: 20_000, resonanceQ: 0.707 };
    filter.type = filterSettings.type; filter.frequency.value = filterSettings.frequencyHz; filter.Q.value = filterSettings.resonanceQ;
    const generation = ++this.generation;
    source.buffer = buffer; source.loop = options.loop ?? true;
    const initialGain = clamp(options.gain ?? 1, 0, 1), initialPan = clamp(options.pan ?? 0, -1, 1);
    const fade = Math.max(0, options.fadeInSeconds ?? 0.8);
    if (!Number.isFinite(fade)) throw new RangeError("fadeInSeconds must be finite.");
    panner.pan.value = initialPan;
    gain.gain.setValueAtTime(fade > 0 ? 0 : initialGain, context.currentTime);
    if (fade > 0) gain.gain.linearRampToValueAtTime(initialGain, context.currentTime + fade);
    source.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(this.master!);
    source.onended = () => {
      const current = this.layers.get(id);
      if (current?.generation === generation) { this.layers.delete(id); this.layerEndedHandler?.(id); }
      source.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect();
    };
    this.layers.set(id, { source, filter, gain, panner, generation });
    try { source.start(); } catch (error) {
      this.layers.delete(id); source.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect(); throw error;
    }
  }

  setLayerGain(id: AudioLayerId, value: number, rampSeconds = 0.04): void {
    if (!Number.isFinite(value) || !Number.isFinite(rampSeconds) || rampSeconds < 0) {
      throw new RangeError("Gain and ramp must be finite; ramp must be non-negative.");
    }
    const layer = this.layers.get(id); if (!layer || !this.context) return;
    const gain = clamp(value, 0, 1), ramp = rampSeconds;
    const now = this.context.currentTime; layer.gain.gain.cancelScheduledValues(now);
    layer.gain.gain.setValueAtTime(layer.gain.gain.value, now); layer.gain.gain.linearRampToValueAtTime(gain, now + ramp);
  }
  setLayerPan(id: AudioLayerId, value: number, rampSeconds = 0.04): void {
    if (!Number.isFinite(value) || !Number.isFinite(rampSeconds) || rampSeconds < 0) {
      throw new RangeError("Pan and ramp must be finite; ramp must be non-negative.");
    }
    const layer = this.layers.get(id); if (!layer || !this.context) return;
    const pan = clamp(value, -1, 1), ramp = rampSeconds;
    const now = this.context.currentTime; layer.panner.pan.cancelScheduledValues(now);
    layer.panner.pan.setValueAtTime(layer.panner.pan.value, now); layer.panner.pan.linearRampToValueAtTime(pan, now + ramp);
  }
  setLayerFilter(id: AudioLayerId, settings: LayerFilterSettings, rampSeconds = 0.08): void {
    const allowed = ["lowpass", "highpass", "bandpass", "notch", "allpass"];
    if (!allowed.includes(settings.type) || !Number.isFinite(settings.frequencyHz) ||
        !Number.isFinite(settings.resonanceQ) || !Number.isFinite(rampSeconds) || rampSeconds < 0 ||
        settings.frequencyHz < 20 || settings.frequencyHz > 20_000 ||
        settings.resonanceQ < 0.0001 || settings.resonanceQ > 24) {
      throw new RangeError("Invalid layer filter type, frequency, resonance, or ramp.");
    }
    const value = { ...settings };
    this.layerFilters.set(id, value);
    const filter = this.layers.get(id)?.filter;
    if (!filter || !this.context) return;
    const now = this.context.currentTime;
    filter.type = value.type;
    filter.frequency.cancelScheduledValues(now);
    filter.frequency.setValueAtTime(filter.frequency.value, now);
    filter.frequency.linearRampToValueAtTime(value.frequencyHz, now + rampSeconds);
    filter.Q.cancelScheduledValues(now);
    filter.Q.setValueAtTime(filter.Q.value, now);
    filter.Q.linearRampToValueAtTime(value.resonanceQ, now + rampSeconds);
  }
  clearLayerFilter(id: AudioLayerId): void { this.layerFilters.delete(id); }

  scheduleLayerGain(id: AudioLayerId, points: readonly AutomationPoint[]): void {
    this.validateAutomationPoints(points, 0, 1);
    const layer = this.layers.get(id);
    if (!layer || !this.context) return;
    this.scheduleParameter(layer.gain.gain, points);
  }

  scheduleLayerPan(id: AudioLayerId, points: readonly AutomationPoint[]): void {
    this.validateAutomationPoints(points, -1, 1);
    const layer = this.layers.get(id);
    if (!layer || !this.context) return;
    this.scheduleParameter(layer.panner.pan, points);
  }

  cancelLayerAutomation(id: AudioLayerId): void {
    const layer = this.layers.get(id);
    if (!layer || !this.context) return;
    const now = this.context.currentTime;
    for (const parameter of [layer.gain.gain, layer.panner.pan]) {
      parameter.cancelScheduledValues(now);
      parameter.setValueAtTime(parameter.value, now);
    }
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

  private scheduleParameter(parameter: AudioParam, points: readonly AutomationPoint[]): void {
    const now = this.context!.currentTime;
    parameter.cancelScheduledValues(now);
    parameter.setValueAtTime(parameter.value, now);
    let previousValue = parameter.value;
    for (const point of points) {
      const time = now + point.timeSeconds;
      if (point.curve === "step") parameter.setValueAtTime(point.value, time);
      else if (point.curve === "exponential" && previousValue > 0 && point.value > 0) {
        parameter.exponentialRampToValueAtTime(point.value, time);
      } else parameter.linearRampToValueAtTime(point.value, time);
      previousValue = point.value;
    }
  }

  stopLayer(id: AudioLayerId, fadeOutSeconds = 0.25): void {
    if (!Number.isFinite(fadeOutSeconds) || fadeOutSeconds < 0) {
      throw new RangeError("fadeOutSeconds must be finite and non-negative.");
    }
    const layer = this.layers.get(id); if (!layer || !this.context) return;
    this.layers.delete(id); const now = this.context.currentTime, fade = Math.max(0.005, fadeOutSeconds);
    layer.gain.gain.cancelScheduledValues(now);
    layer.gain.gain.cancelScheduledValues(now); layer.gain.gain.setValueAtTime(layer.gain.gain.value, now);
    layer.gain.gain.linearRampToValueAtTime(0, now + fade);
    try { layer.source.stop(now + fade + 0.02); } catch { /* source already stopped */ }
  }
  stopAll(fadeOutSeconds = 0.25): void { for (const id of [...this.layers.keys()]) this.stopLayer(id, fadeOutSeconds); }
  setMasterGain(value: number, rampSeconds = 0.04): void {
    if (!Number.isFinite(value) || !Number.isFinite(rampSeconds) || rampSeconds < 0) throw new RangeError("Master gain and ramp must be finite; ramp must be non-negative.");
    this.masterGain = clamp(value, 0, 1); if (!this.master || !this.context) return;
    const now = this.context.currentTime; this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : this.masterGain, now + rampSeconds);
  }
  setMuted(muted: boolean): void { this.muted = muted; this.setMasterGain(this.masterGain, 0.03); }
  setEqualizer(settings: AudioEqualizerSettings, rampSeconds = 0.08): void {
    const values = [settings.lowGainDb, settings.midGainDb, settings.highGainDb, rampSeconds];
    if (!values.every(Number.isFinite) || rampSeconds < 0) throw new RangeError("Equalizer values must be finite.");
    this.equalizer = { lowGainDb: clamp(settings.lowGainDb, -12, 12), midGainDb: clamp(settings.midGainDb, -12, 12), highGainDb: clamp(settings.highGainDb, -12, 12) };
    this.applyEqualizer(this.equalizer, rampSeconds);
  }
  setSpectralTilt(dbPerOctave: number, rampSeconds = 0.12): void {
    if (!Number.isFinite(dbPerOctave) || !Number.isFinite(rampSeconds) || rampSeconds < 0) throw new RangeError("Spectral tilt and ramp must be finite; ramp must be non-negative.");
    this.spectralTiltDbPerOctave = clamp(dbPerOctave, -6, 6);
    this.applySpectralTilt(this.spectralTiltDbPerOctave, rampSeconds);
  }
  setCompressor(settings: AudioCompressorSettings): void {
    if (!Object.values(settings).every(Number.isFinite)) throw new RangeError("Compressor values must be finite.");
    this.compressor = { threshold: clamp(settings.threshold, -60, 0), knee: clamp(settings.knee, 0, 40), ratio: clamp(settings.ratio, 1, 20), attack: clamp(settings.attack, 0.001, 1), release: clamp(settings.release, 0.01, 2) };
    if (this.limiter) this.configureCompressorNode(this.limiter, this.compressor);
  }
  setLayerEndedHandler(handler: (id: AudioLayerId) => void): void { this.layerEndedHandler = handler; }
  getDiagnostics(): AudioOutputDiagnostics {
    const context = this.context;
    let peakLevel: number | undefined;
    let rmsLevel: number | undefined;
    let spectrum: number[] | undefined;
    if (context && this.analyser) {
      const time = new Float32Array(this.analyser.fftSize);
      this.analyser.getFloatTimeDomainData(time);
      let peak = 0, sumSquares = 0;
      for (const sample of time) { peak = Math.max(peak, Math.abs(sample)); sumSquares += sample * sample; }
      peakLevel = peak;
      rmsLevel = Math.sqrt(sumSquares / time.length);
      const frequency = new Float32Array(this.analyser.frequencyBinCount);
      this.analyser.getFloatFrequencyData(frequency);
      spectrum = Array.from({ length: 24 }, (_, band) => {
        const start = Math.max(1, Math.floor(Math.pow(frequency.length, band / 24)));
        const end = Math.max(start + 1, Math.floor(Math.pow(frequency.length, (band + 1) / 24)));
        let total = 0, count = 0;
        for (let bin = start; bin < Math.min(end, frequency.length); bin++) {
          const db = frequency[bin];
          if (Number.isFinite(db)) { total += Math.max(0, Math.min(1, (db + 90) / 90)); count++; }
        }
        return count ? total / count : 0;
      });
    }
    return {
      state: !context ? "uninitialized" : context.state === "closed" ? "closed" : context.state === "running" ? "running" : "suspended",
      ...(context ? { sampleRate: context.sampleRate, currentTime: context.currentTime, baseLatency: context.baseLatency, outputLatency: context.outputLatency } : {}),
      ...(peakLevel === undefined ? {} : { peakLevel, rmsLevel, spectrum }),
      activeLayers: this.layers.size
    };
  }
  async resume(): Promise<void> { await this.ensureContext(); }
  async suspend(): Promise<void> { if (this.context?.state === "running") await this.context.suspend(); }
  async dispose(): Promise<void> {
    if (this.disposed) return; this.disposed = true;
    for (const layer of this.layers.values()) {
      try { layer.source.stop(); } catch { /* source may already have stopped */ }
      layer.source.disconnect(); layer.filter.disconnect(); layer.gain.disconnect(); layer.panner.disconnect();
    }
    this.layers.clear(); this.layerFilters.clear(); if (this.context && this.context.state !== "closed") await this.context.close();
    this.context = null; this.master = null; this.tiltLowShelf = null; this.tiltHighShelf = null;
    this.lowShelf = null; this.midPeak = null; this.highShelf = null; this.limiter = null; this.analyser = null;
  }
  private applyEqualizer(settings: AudioEqualizerSettings, rampSeconds: number): void {
    if (!this.context || !this.lowShelf || !this.midPeak || !this.highShelf) return;
    const now = this.context.currentTime, ramp = Math.max(0, rampSeconds);
    const nodes = [[this.lowShelf.gain, settings.lowGainDb], [this.midPeak.gain, settings.midGainDb], [this.highShelf.gain, settings.highGainDb]] as const;
    for (const [parameter, value] of nodes) {
      parameter.cancelScheduledValues(now); parameter.setValueAtTime(parameter.value, now);
      parameter.linearRampToValueAtTime(value, now + ramp);
    }
  }
  private applySpectralTilt(dbPerOctave: number, rampSeconds: number): void {
    if (!this.context || !this.tiltLowShelf || !this.tiltHighShelf) return;
    const now = this.context.currentTime, ramp = Math.max(0, rampSeconds);
    // Two octaves from the 1 kHz pivot to each shelf: gain = slope × octave span.
    const nodes = [[this.tiltLowShelf.gain, -2 * dbPerOctave], [this.tiltHighShelf.gain, 2 * dbPerOctave]] as const;
    for (const [parameter, value] of nodes) {
      parameter.cancelScheduledValues(now); parameter.setValueAtTime(parameter.value, now);
      parameter.linearRampToValueAtTime(value, now + ramp);
    }
  }
  private configureCompressorNode(node: DynamicsCompressorNode, settings: AudioCompressorSettings): void {
    node.threshold.value = settings.threshold; node.knee.value = settings.knee; node.ratio.value = settings.ratio;
    node.attack.value = settings.attack; node.release.value = settings.release;
  }
}
