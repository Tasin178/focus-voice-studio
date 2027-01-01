import { describe, expect, it, vi } from "vitest";
import { T_Engine } from "../src/engines/audio/T_Engine";
import type { AudioOutput } from "../src/engines/audio/AudioOutput";

type SpectralTiltSpy = (dbPerOctave: number, rampSeconds?: number) => void;

function createOutput(): AudioOutput & { setSpectralTilt: ReturnType<typeof vi.fn<SpectralTiltSpy>> } {
  return {
    startLayer: vi.fn(async () => {}),
    setLayerGain: vi.fn(),
    stopLayer: vi.fn(),
    stopAll: vi.fn(),
    setMasterGain: vi.fn(),
    setMuted: vi.fn(),
    setEqualizer: vi.fn(),
    setSpectralTilt: vi.fn<SpectralTiltSpy>(),
    setCompressor: vi.fn(),
    resume: vi.fn(async () => {}),
    suspend: vi.fn(async () => {}),
    dispose: vi.fn(async () => {})
  };
}

describe("T_Engine spectral tilt", () => {
  it("forwards a positive brightening tilt to the output", () => {
    const output = createOutput();
    const engine = new T_Engine(output);
    engine.setSpectralTilt(3);
    expect(output.setSpectralTilt).toHaveBeenLastCalledWith(3, 0.12);
  });

  it("clamps the tilt to the supported ±6 dB/octave range", () => {
    const output = createOutput();
    const engine = new T_Engine(output);
    engine.setSpectralTilt(9);
    expect(output.setSpectralTilt).toHaveBeenLastCalledWith(6, 0.12);
    engine.setSpectralTilt(-9, 0.2);
    expect(output.setSpectralTilt).toHaveBeenLastCalledWith(-6, 0.2);
  });

  it("rejects non-finite tilt and negative ramp values", () => {
    const engine = new T_Engine(createOutput());
    expect(() => engine.setSpectralTilt(Number.NaN)).toThrow(RangeError);
    expect(() => engine.setSpectralTilt(1, -0.1)).toThrow(RangeError);
  });
});
