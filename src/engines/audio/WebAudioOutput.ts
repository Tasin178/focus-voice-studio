import type { AudioCompressorSettings, AudioEqualizerSettings, AudioLayerId, AudioOutput, AudioOutputDiagnostics, AutomationLane, AutomationPoint, LayerEffect, LayerFilterSettings, LayerStartOptions } from "./AudioOutput";
interface LayerNodes { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; panner: StereoPannerNode; effectNodes: AudioNode[]; effectOscillators: OscillatorNode[]; effectMixGain: GainNode; targetGain: number; generation: number; }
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
  private layerEffects = new Map<AudioLayerId, LayerEffect[]>();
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
    const effectNodes: AudioNode[] = [], effectOscillators: OscillatorNode[] = [];
    source.connect(filter);
    const effectMixGain = this.connectEffectChain(context, filter, gain, this.layerEffects.get(id) ?? [], effectNodes, effectOscillators, 1);
    gain.connect(panner); panner.connect(this.master!);
    const layerState: LayerNodes = { source, filter, gain, panner, effectNodes, effectOscillators, effectMixGain, targetGain: initialGain, generation };
    source.onended = () => {
      const current = this.layers.get(id);
      if (current?.generation === generation) { this.layers.delete(id); this.layerEndedHandler?.(id); }
      this.disconnectEffectChain(layerState.effectNodes, layerState.effectOscillators);
      source.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect();
    };
    this.layers.set(id, layerState);
    try { source.start(); } catch (error) {
      this.layers.delete(id); this.disconnectEffectChain(effectNodes, effectOscillators); source.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect(); throw error;
    }
  }

  setLayerGain(id: AudioLayerId, value: number, rampSeconds = 0.04): void {
    if (!Number.isFinite(value) || !Number.isFinite(rampSeconds) || rampSeconds < 0) {
      throw new RangeError("Gain and ramp must be finite; ramp must be non-negative.");
    }
    const layer = this.layers.get(id); if (!layer || !this.context) return;
    const gain = clamp(value, 0, 1), ramp = rampSeconds;
    layer.targetGain = gain;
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

  setLayerEffects(id: AudioLayerId, effects: readonly LayerEffect[]): void {
    this.validateLayerEffects(effects);
    const value = effects.map(effect => ({ ...effect }));
    this.layerEffects.set(id, value);
    const layer = this.layers.get(id);
    if (!layer || !this.context) return;
    const now = this.context.currentTime;
    const previousNodes = layer.effectNodes;
    const previousOscillators = layer.effectOscillators;
    const previousMix = layer.effectMixGain;
    const nextNodes: AudioNode[] = [];
    const nextOscillators: OscillatorNode[] = [];
    const nextMix = this.connectEffectChain(this.context, layer.filter, layer.gain, value, nextNodes, nextOscillators, 0);
    previousMix.gain.cancelScheduledValues(now);
    previousMix.gain.setValueAtTime(previousMix.gain.value, now);
    previousMix.gain.linearRampToValueAtTime(0, now + 0.035);
    nextMix.gain.setValueAtTime(0, now);
    nextMix.gain.linearRampToValueAtTime(1, now + 0.035);
    layer.effectNodes = nextNodes;
    layer.effectOscillators = nextOscillators;
    layer.effectMixGain = nextMix;
    setTimeout(() => this.disconnectEffectChain(previousNodes, previousOscillators), 60);
  }

  clearLayerEffects(id: AudioLayerId): void {
    this.layerEffects.delete(id);
    this.setLayerEffects(id, []);
  }

  private validateLayerEffects(effects: readonly LayerEffect[]): void {
    if (!Array.isArray(effects) || effects.length > 8) throw new RangeError("A layer can contain at most 8 effects.");
    const ids = new Set<string>();
    for (const effect of effects) {
      if (!effect || typeof effect.id !== "string" || !effect.id.trim() || effect.id.length > 64 || ids.has(effect.id))
        throw new RangeError("Effect IDs must be unique, non-empty strings up to 64 characters.");
      ids.add(effect.id);
      if (effect.enabled !== undefined && typeof effect.enabled !== "boolean") throw new TypeError("Effect enabled flag must be boolean.");
      const check = (value: number, min: number, max: number) => {
        if (!Number.isFinite(value) || value < min || value > max) throw new RangeError("Invalid effect parameter.");
      };
      if (effect.type === "delay") {
        check(effect.timeSeconds, 0.01, 2); check(effect.feedback, 0, 0.85); check(effect.mix, 0, 1);
      } else if (effect.type === "chorus") {
        check(effect.rateHz, 0.05, 8); check(effect.depth, 0, 0.02); check(effect.delayMs, 5, 40);
      } else if (effect.type === "tremolo") {
        check(effect.rateHz, 0.05, 20); check(effect.depth, 0, 1);
      } else if (effect.type === "saturation") {
        check(effect.amount, 0, 1);
      } else if (effect.type === "reverb") {
        check(effect.decaySeconds, 0.1, 8); check(effect.mix, 0, 1);
      } else throw new RangeError("Unsupported effect type.");
    }
  }

  private connectEffectChain(
    context: AudioContext,
    input: AudioNode,
    output: AudioNode,
    effects: readonly LayerEffect[],
    nodes: AudioNode[],
    oscillators: OscillatorNode[],
    initialMix: number
  ): GainNode {
    let current = input;
    for (const effect of effects) {
      if (effect.enabled === false) continue;
      if (effect.type === "saturation") {
        const shaper = context.createWaveShaper();
        const curve = new Float32Array(2048);
        const drive = 1 + effect.amount * 20;
        const normalizer = Math.tanh(drive);
        for (let i = 0; i < curve.length; i++) {
          const x = (i / (curve.length - 1)) * 2 - 1;
          curve[i] = Math.tanh(x * drive) / normalizer;
        }
        shaper.curve = curve;
        shaper.oversample = "4x";
        current.connect(shaper); current = shaper; nodes.push(shaper);
      } else if (effect.type === "tremolo") {
        const amp = context.createGain();
        const lfo = context.createOscillator();
        const depth = context.createGain();
        amp.gain.value = 1 - effect.depth / 2;
        lfo.frequency.value = effect.rateHz;
        depth.gain.value = effect.depth / 2;
        lfo.connect(depth); depth.connect(amp.gain); lfo.start();
        current.connect(amp); current = amp;
        nodes.push(amp, depth); oscillators.push(lfo);
      } else if (effect.type === "chorus") {
        const delay = context.createDelay(0.1);
        const lfo = context.createOscillator();
        const depth = context.createGain();
        delay.delayTime.value = effect.delayMs / 1000;
        lfo.frequency.value = effect.rateHz;
        depth.gain.value = effect.depth;
        lfo.connect(depth); depth.connect(delay.delayTime); lfo.start();
        current.connect(delay); current = delay;
        nodes.push(delay, depth); oscillators.push(lfo);
      } else if (effect.type === "delay") {
        const groupIn = context.createGain(), groupOut = context.createGain();
        const delay = context.createDelay(2), feedback = context.createGain();
        const dry = context.createGain(), wet = context.createGain();
        delay.delayTime.value = effect.timeSeconds;
        feedback.gain.value = effect.feedback;
        dry.gain.value = 1 - effect.mix;
        wet.gain.value = effect.mix;
        groupIn.connect(dry); dry.connect(groupOut);
        groupIn.connect(delay); delay.connect(feedback); feedback.connect(delay);
        delay.connect(wet); wet.connect(groupOut);
        current.connect(groupIn); current = groupOut;
        nodes.push(groupIn, groupOut, delay, feedback, dry, wet);
      } else if (effect.type === "reverb") {
        const groupIn = context.createGain(), groupOut = context.createGain();
        const convolver = context.createConvolver();
        const dry = context.createGain(), wet = context.createGain();
        const length = Math.max(1, Math.floor(context.sampleRate * effect.decaySeconds));
        const impulse = context.createBuffer(2, length, context.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
          const data = impulse.getChannelData(channel);
          for (let i = 0; i < length; i++) {
            const t = i / length;
            const noise = Math.sin((i + 1) * (12.9898 + channel * 17.31)) * Math.cos((i + 1) * 78.233);
            data[i] = noise * Math.pow(1 - t, 2.8);
          }
        }
        convolver.buffer = impulse;
        dry.gain.value = 1 - effect.mix;
        wet.gain.value = effect.mix;
        groupIn.connect(dry); dry.connect(groupOut);
        groupIn.connect(convolver); convolver.connect(wet); wet.connect(groupOut);
        current.connect(groupIn); current = groupOut;
        nodes.push(groupIn, groupOut, convolver, dry, wet);
      }
    }
    const chainMix = context.createGain();
    chainMix.gain.value = initialMix;
    current.connect(chainMix);
    chainMix.connect(output);
    nodes.push(chainMix);
    return chainMix;
  }

  private disconnectEffectChain(nodes: AudioNode[], oscillators: OscillatorNode[]): void {
    for (const oscillator of oscillators) {
      try { oscillator.stop(); } catch { /* oscillator may already have stopped */ }
      oscillator.disconnect();
    }
    for (const node of nodes) node.disconnect();
    nodes.length = 0;
    oscillators.length = 0;
  }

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

  scheduleLayerGainLane(id: AudioLayerId, lane: AutomationLane): void {
    const layer = this.layers.get(id);
    if (!layer || !this.context) throw new RangeError("Automation requires an active layer.");
    this.scheduleLane(layer.gain.gain, lane, 0, 1);
  }

  scheduleLayerPanLane(id: AudioLayerId, lane: AutomationLane): void {
    const layer = this.layers.get(id);
    if (!layer || !this.context) throw new RangeError("Automation requires an active layer.");
    this.scheduleLane(layer.panner.pan, lane, -1, 1);
  }

  private scheduleLane(parameter: AudioParam, lane: AutomationLane, min: number, max: number): void {
    if (!lane || !Array.isArray(lane.points) || lane.points.length < 2 || lane.points.length > 256 ||
        (lane.timebase !== "seconds" && lane.timebase !== "beats")) {
      throw new RangeError("Automation lane requires 2 to 256 points and a valid timebase.");
    }
    const loopCount = lane.loopCount ?? 1;
    if (!Number.isInteger(loopCount) || loopCount < 1 || loopCount > 256) {
      throw new RangeError("Automation loopCount must be an integer in [1, 256].");
    }
    if (lane.timebase === "beats" &&
        (!Number.isFinite(lane.tempoBpm) || (lane.tempoBpm ?? 0) < 20 || (lane.tempoBpm ?? 0) > 300)) {
      throw new RangeError("Beat-based automation requires tempoBpm in [20, 300].");
    }
    const secondsPerUnit = lane.timebase === "beats" ? 60 / lane.tempoBpm! : 1;
    const periodUnits = lane.points[lane.points.length - 1].position;
    if (lane.points.length * loopCount > 4096) throw new RangeError("Expanded automation lane exceeds 4096 points.");
    if (!Number.isFinite(periodUnits) || periodUnits <= 0 || periodUnits > 3600 ||
        periodUnits * secondsPerUnit > 3600 ||
        (loopCount > 1 && lane.points[0].position !== 0)) {
      throw new RangeError("Looped automation must start at zero and have a positive period.");
    }
    const expanded: AutomationPoint[] = [];
    for (let loop = 0; loop < loopCount; loop++) {
      for (let index = 0; index < lane.points.length; index++) {
        const point = lane.points[index];
        if (!Number.isFinite(point.position) || point.position < 0 || point.position > 3600 ||
            (index > 0 && point.position <= lane.points[index - 1].position) ||
            !Number.isFinite(point.value) || point.value < min || point.value > max ||
            !["step", "linear", "exponential", undefined].includes(point.curve)) {
          throw new RangeError("Invalid automation lane point.");
        }
        expanded.push({
          timeSeconds: (point.position + loop * periodUnits) * secondsPerUnit,
          value: point.value,
          curve: loop > 0 && index === 0 ? "step" : point.curve
        });
      }
    }
    this.scheduleParameter(parameter, expanded);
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
      this.disconnectEffectChain(layer.effectNodes, layer.effectOscillators);
      layer.source.disconnect(); layer.filter.disconnect(); layer.gain.disconnect(); layer.panner.disconnect();
    }
    this.layers.clear(); this.layerFilters.clear(); this.layerEffects.clear(); if (this.context && this.context.state !== "closed") await this.context.close();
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
