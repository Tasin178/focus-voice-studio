import { useState } from "react";
import { T_Engine } from "./T_Engine";
import type { ProceduralSourceType } from "./ProceduralSources";

const SOURCE_OPTIONS: { value: ProceduralSourceType; label: string; family: string }[] = [
  { value: "white-noise", label: "White noise", family: "Noise" },
  { value: "pink-noise", label: "Pink noise", family: "Noise" },
  { value: "brown-noise", label: "Brown noise", family: "Noise" },
  { value: "blue-noise", label: "Blue noise", family: "Noise" },
  { value: "violet-noise", label: "Violet noise", family: "Noise" },
  { value: "lowpass-noise", label: "Filtered noise", family: "Noise" },
  { value: "sine-oscillator", label: "Sine oscillator", family: "Oscillator" },
  { value: "triangle-oscillator", label: "Triangle oscillator", family: "Oscillator" },
  { value: "square-oscillator", label: "Square oscillator", family: "Oscillator" },
  { value: "sawtooth-oscillator", label: "Sawtooth oscillator", family: "Oscillator" },
  { value: "multi-tone", label: "Multi-tone stack", family: "Tonal" },
  { value: "harmonic-stack", label: "Harmonic series", family: "Tonal" },
  { value: "am-tone", label: "Amplitude-modulated tone", family: "Modulation" },
  { value: "frequency-sweep", label: "Frequency sweep", family: "Modulation" },
  { value: "pulse-train", label: "Pulse train", family: "Rhythmic" },
  { value: "sample-hold", label: "Sample & hold", family: "Random" }
];

const RATE = 48_000;

export function TonalSourcePanel({ engine }: { engine: T_Engine }) {
  const [sourceType, setSourceType] = useState<ProceduralSourceType>("sine-oscillator");
  const [frequency, setFrequency] = useState(220);
  const [endFrequency, setEndFrequency] = useState(880);
  const [amplitude, setAmplitude] = useState(16);
  const [modulationRate, setModulationRate] = useState(4);
  const [modulationDepth, setModulationDepth] = useState(50);
  const [duration, setDuration] = useState(12);
  const [error, setError] = useState("");

  const layerId = "source-" + sourceType;
  const active = engine.snapshot.activeLayers.includes(layerId);

  const toggle = async () => {
    setError("");
    if (engine.snapshot.activeLayers.includes(layerId)) {
      engine.stop(layerId);
      return;
    }
    try {
      await engine.playProceduralSource(layerId, {
        type: sourceType,
        durationSeconds: duration,
        frequencyHz: frequency,
        endFrequencyHz: endFrequency,
        amplitude: amplitude / 100,
        modulationRateHz: modulationRate,
        modulationDepth: modulationDepth / 100,
        seed: 0x71e91
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The source could not start.");
    }
  };

  return <section className="te-panel">
    <div className="te-section-title">
      <div><small>01B / PROCEDURAL SOURCE LAB</small><h2>Generator library</h2></div>
      <span className="te-chip">16 SOURCE TYPES</span>
    </div>
    <p className="te-generator-note">Choose a generator family and shape its parameters. Each source is rendered into an independently controllable layer. These are sound-design primitives, not validated focus or health interventions.</p>
    <div className="te-control-grid">
      <label>Generator
        <select value={sourceType} onChange={event => setSourceType(event.target.value as ProceduralSourceType)}>
          {(["Noise", "Oscillator", "Tonal", "Modulation", "Rhythmic", "Random"] as const).map(family =>
            <optgroup label={family} key={family}>
              {SOURCE_OPTIONS.filter(option => option.family === family).map(option =>
                <option key={option.value} value={option.value}>{option.label}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      <label>Base frequency <output>{frequency.toLocaleString()} Hz</output>
        <input aria-label="Source frequency in hertz" type="range" min="40" max="10000" step="1" value={frequency}
          onChange={event => setFrequency(Number(event.target.value))} />
      </label>
      <label>End frequency <output>{endFrequency.toLocaleString()} Hz</output>
        <input aria-label="Sweep end frequency in hertz" type="range" min="40" max="16000" step="1" value={endFrequency}
          onChange={event => setEndFrequency(Number(event.target.value))} />
      </label>
      <label>Amplitude <output>{amplitude}%</output>
        <input aria-label="Source amplitude" type="range" min="1" max="60" value={amplitude}
          onChange={event => setAmplitude(Number(event.target.value))} />
      </label>
      <label>Modulation rate <output>{modulationRate.toFixed(1)} Hz</output>
        <input aria-label="Modulation rate" type="range" min="0.1" max="30" step="0.1" value={modulationRate}
          onChange={event => setModulationRate(Number(event.target.value))} />
      </label>
      <label>Modulation depth <output>{modulationDepth}%</output>
        <input aria-label="Modulation depth" type="range" min="0" max="100" value={modulationDepth}
          onChange={event => setModulationDepth(Number(event.target.value))} />
      </label>
      <label>Loop segment <output>{duration} seconds</output>
        <input aria-label="Source loop segment duration" type="range" min="4" max="30" value={duration}
          onChange={event => setDuration(Number(event.target.value))} />
      </label>
    </div>
    <button className="te-primary-action" type="button" onClick={() => void toggle()}>
      {active ? "Stop source layer" : "Generate source layer"}
    </button>
    <p className="te-disclaimer">Tones and high-frequency noise can be uncomfortable. Start quietly. Digital amplitude is not a dB SPL measurement.</p>
    {error && <p className="te-error" role="alert">{error}</p>}
  </section>;
}
