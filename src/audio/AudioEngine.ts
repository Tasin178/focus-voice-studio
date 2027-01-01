import { SoundEngine } from "../engines/audio/SoundEngine";
import { WebAudioOutput } from "../engines/audio/WebAudioOutput";
import type { NoiseColor } from "./noise";

/** Compatibility facade for the current UI. New features should use SoundEngine directly. */
export class AudioEngine {
  private readonly engine = new SoundEngine(new WebAudioOutput(), 48_000);

  get isRunning(): boolean { return this.engine.snapshot.activeLayers.length > 0; }
  get activeLayers(): readonly NoiseColor[] { return this.engine.snapshot.activeLayers as readonly NoiseColor[]; }

  async play(color: NoiseColor): Promise<void> { await this.engine.start(color); }
  stop(color: NoiseColor): void { this.engine.stop(color); }
  stopAll(): void { this.engine.stopAll(); }
  setMasterVolume(value: number): void { this.engine.setMasterGain(value); }
  setLayerGain(id: NoiseColor, value: number): void { this.engine.setLayerGain(id, value); }
  setLayerPan(id: NoiseColor, value: number): void { this.engine.setLayerPan(id, value); }
  setEqualizer(settings: { lowGainDb?: number; midGainDb?: number; highGainDb?: number }): void { this.engine.setEqualizer(settings); }
  setCompressor(settings: { threshold?: number; ratio?: number; knee?: number; attack?: number; release?: number }): void { this.engine.setCompressor(settings); }
  setMuted(value: boolean): void { this.engine.setMuted(value); }
  async dispose(): Promise<void> { await this.engine.dispose(); }
}
