import { createNoiseSamples, type NoiseColor } from "./noise";

export class AudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private sources = new Map<NoiseColor, { source: AudioBufferSourceNode; gain: GainNode }>();

  get isRunning(): boolean {
    return this.sources.size > 0;
  }

  private async ensureContext(): Promise<AudioContext> {
    if (!this.context) {
      const Context = window.AudioContext;
      this.context = new Context();
      this.master = this.context.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.context.destination);
    }
    if (this.context.state !== "running") await this.context.resume();
    return this.context;
  }

  async play(color: NoiseColor): Promise<void> {
    const context = await this.ensureContext();
    if (this.sources.has(color)) return;

    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const samples = createNoiseSamples({ sampleRate: context.sampleRate, seconds: 4, color });
    // Web Audio expects an ArrayBuffer-backed typed array. Copy to avoid
    // TypeScript 7's broader ArrayBufferLike return type from the generator.
    const channelData = new Float32Array(buffer.length);
    channelData.set(samples);
    buffer.copyToChannel(channelData, 0);

    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(1, context.currentTime + 0.8);
    source.connect(gain).connect(this.master!);
    source.start();
    this.sources.set(color, { source, gain });
  }

  stop(color: NoiseColor): void {
    const item = this.sources.get(color);
    if (!item || !this.context) return;
    const now = this.context.currentTime;
    item.gain.gain.cancelScheduledValues(now);
    item.gain.gain.setValueAtTime(item.gain.gain.value, now);
    item.gain.gain.linearRampToValueAtTime(0, now + 0.25);
    item.source.stop(now + 0.27);
    this.sources.delete(color);
  }

  stopAll(): void {
    for (const color of [...this.sources.keys()]) this.stop(color);
  }

  setMasterVolume(value: number): void {
    if (!this.master || !this.context) return;
    const safe = Math.min(0.7, Math.max(0, value));
    this.master.gain.setTargetAtTime(safe, this.context.currentTime, 0.04);
  }

  async dispose(): Promise<void> {
    this.stopAll();
    if (this.context) await this.context.close();
    this.context = null;
    this.master = null;
  }
}
