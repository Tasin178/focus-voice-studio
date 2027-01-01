import { describe, expect, it } from "vitest";
import { WebAudioOutput } from "../src/engines/audio/WebAudioOutput";

describe("WebAudioOutput argument validation", () => {
  it("rejects infinite raw gain instead of clamping it to full scale", () => {
    const output = new WebAudioOutput();
    expect(() => output.setLayerGain("missing", Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("rejects infinite pan and negative automation ramps", () => {
    const output = new WebAudioOutput();
    expect(() => output.setLayerPan("missing", Number.NEGATIVE_INFINITY)).toThrow(RangeError);
    expect(() => output.setLayerGain("missing", 0.5, -0.01)).toThrow(RangeError);
    expect(() => output.setLayerPan("missing", 0, -0.01)).toThrow(RangeError);
  });

  it("rejects negative or non-finite stop fades even for inactive layers", () => {
    const output = new WebAudioOutput();
    expect(() => output.stopLayer("missing", -1)).toThrow(RangeError);
    expect(() => output.stopLayer("missing", Number.NaN)).toThrow(RangeError);
  });
  it("validates automation lanes before scheduling", () => {
    const output = new WebAudioOutput();
    expect(() => output.scheduleLayerGain?.("missing", [])).toThrow(RangeError);
    expect(() => output.scheduleLayerGain?.("missing", [{ timeSeconds: 0, value: 1.2 }])).toThrow(RangeError);
    expect(() => output.scheduleLayerPan?.("missing", [{ timeSeconds: 2, value: 0.2 }, { timeSeconds: 1, value: -0.2 }])).toThrow(RangeError);
    expect(() => output.scheduleLayerGain?.("missing", [{ timeSeconds: 0, value: 0.2, curve: "unknown" as never }])).toThrow(RangeError);
  });

  it("rejects unsafe effect-chain parameters before building audio nodes", () => {
    const output = new WebAudioOutput();
    expect(() => output.setLayerEffects?.("layer", [
      { id: "delay", type: "delay", timeSeconds: 0.2, feedback: 0.95, mix: 0.5 }
    ])).toThrow(RangeError);
    expect(() => output.setLayerEffects?.("layer", [
      { id: "chorus", type: "chorus", rateHz: 10, depth: 0.01, delayMs: 20 }
    ])).toThrow(RangeError);
    expect(() => output.setLayerEffects?.("layer", [
      { id: "same", type: "tremolo", rateHz: 4, depth: 0.5 },
      { id: "same", type: "saturation", amount: 0.2 }
    ])).toThrow(RangeError);
  });

});
