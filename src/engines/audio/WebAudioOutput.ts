import type { NoiseColor } from "../../audio/noise";
import type { AudioOutput, LayerStartOptions } from "./AudioOutput";

interface LayerNodes {
  source: AudioBufferSourceNode;
  gain: GainNode;
  generation: number;
}

type AudioContextFactory = () => AudioContext;

/** Browser adapter: one shared context, one gain node per layer, and a protected master bus. */
export class WebAudioOutput implements AudioOutput {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private layers = new Map<NoiseColor, LayerNodes>();
  private generation = 0;
  private masterGain = 0.22;
  private muted = false;
  private disposed = false;

  constructor(private readonly createContext: AudioContextFactory = () => new AudioContext()) {}

  private async ensureContext(): Promise<AudioContext> {
    if (this.disposed) throw new Error("Audio output has been disposed.");
    if (!this.context) {
      const context = this.createContext();
      const master = context.createGain();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 3;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.25;
      master.gain.value = this.muted ? 0 : this.masterGain;
      master.connect(limiter);
      limiter.connect(context.destination);
      this.context = context;
      this.master = master;
    }
    if (this.context.state !== "running") await this.context.resume();
    return this.context;
  }

  async startLayer(id: NoiseColor, samples: Float32Array, sampleRate: number, options: LayerStartOptions = {}): Promise<void> {
    if (this.layers.has(id)) return;
    if (samples.length === 0 || !Number.isFinite(sampleRate) || sampleRate < 8000) {
      throw new RangeError("A non-empty audio buffer and valid sample rate are required.");
    }
    const context = await this.ensureContext();
    if (this.disposed) throw new Error("Audio output has been disposed.");
    if (this.layers.has(id)) return;
    const buffer = context.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(new Float32Array(samples), 0);
    const source = context.createBufferSource();
    const gain = context.createGain();
    const generation = ++this.generation;
    source.buffer = buffer;
    source.loop = true;
    const initialGain = Math.min(1, Math.max(0, options.gain ?? 1));
    const fade = Math.max(0, options.fadeInSeconds ?? 0.8);
    gain.gain.setValueAtTime(fade > 0 ? 0 : initialGain, context.currentTime);
    if (fade > 0) gain.gain.linearRampToValueAtTime(initialGain, context.currentTime + fade);
    source.connect(gain);
    gain.connect(this.master!);
    source.onended = () => {
      const current = this.layers.get(id);
      if (current?.generation === generation) this.layers.delete(id);
      source.disconnect();
      gain.disconnect();
    };
    this.layers.set(id, { source, gain, generation });
    try {
      source.start();
    } catch (error) {
      this.layers.delete(id);
      source.disconnect();
      gain.disconnect();
      throw error;
    }
  }

  setLayerGain(id: NoiseColor, value: number, rampSeconds = 0.04): void {
    const layer = this.layers.get(id);
    if (!layer || !this.context) return;
    const gain = Math.min(1, Math.max(0, value));
    const now = this.context.currentTime;
    layer.gain.gain.cancelScheduledValues(now);
    layer.gain.gain.setValueAtTime(layer.gain.gain.value, now);
    layer.gain.gain.linearRampToValueAtTime(gain, now + Math.max(0, rampSeconds));
  }

  stopLayer(id: NoiseColor, fadeOutSeconds = 0.25): void {
    const layer = this.layers.get(id);
    if (!layer || !this.context) return;
    this.layers.delete(id);
    const now = this.context.currentTime;
    const fade = Math.max(0.005, fadeOutSeconds);
    layer.gain.gain.cancelScheduledValues(now);
    layer.gain.gain.setValueAtTime(layer.gain.gain.value, now);
    layer.gain.gain.linearRampToValueAtTime(0, now + fade);
    try { layer.source.stop(now + fade + 0.02); } catch { /* source already stopped */ }
  }

  stopAll(fadeOutSeconds = 0.25): void {
    for (const id of [...this.layers.keys()]) this.stopLayer(id, fadeOutSeconds);
  }

  setMasterGain(value: number, rampSeconds = 0.04): void {
    this.masterGain = Math.min(0.7, Math.max(0, value));
    if (!this.master || !this.context) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : this.masterGain, now + Math.max(0, rampSeconds));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.setMasterGain(this.masterGain, 0.03);
  }

  async resume(): Promise<void> { await this.ensureContext(); }

  async suspend(): Promise<void> {
    if (this.context?.state === "running") await this.context.suspend();
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    for (const layer of this.layers.values()) {
      try { layer.source.stop(); } catch { /* source may already have stopped */ }
      layer.source.disconnect();
      layer.gain.disconnect();
    }
    this.layers.clear();
    if (this.context && this.context.state !== "closed") await this.context.close();
    this.context = null;
    this.master = null;
  }
}
