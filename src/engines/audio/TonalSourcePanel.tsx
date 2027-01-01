import { useState } from "react";
import { createToneSamples, type ToneWaveform } from "./ProceduralSources";
import { T_Engine } from "./T_Engine";

const RATE = 48_000;
const LAYER_ID = "user-tone";

export function TonalSourcePanel({ engine }: { engine: T_Engine }) {
  const [frequency, setFrequency] = useState(440);
  const [waveform, setWaveform] = useState<ToneWaveform>("sine");
  const [amplitude, setAmplitude] = useState(12);
  const [duration, setDuration] = useState(12);
  const [error, setError] = useState("");

  const active = engine.snapshot.activeLayers.includes(LAYER_ID);

  const toggle = async () => {
    setError("");
    if (engine.snapshot.activeLayers.includes(LAYER_ID)) {
      engine.stop(LAYER_ID);
      return;
    }
    try {
      const samples = createToneSamples({
        sampleRate: RATE,
        durationSeconds: duration,
        frequencyHz: frequency,
        amplitude: amplitude / 100,
        waveform,
        fadeInSeconds: 0.08,
        fadeOutSeconds: 0.08
      });
      await engine.playSamples(LAYER_ID, samples, RATE, {
        gain: 1,
        fadeInSeconds: 0.08,
        loop: true
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The tone could not start.");
    }
  };

  return <section className="te-panel">
    <div className="te-section-title">
      <div><small>01B / TONAL GENERATOR</small><h2>Frequency lab</h2></div>
      <span className="te-chip">USER-DEFINED</span>
    </div>
    <p className="te-generator-note">Generate an actual oscillator at a frequency you choose. This is a sound-design control, not a scientifically validated “focus frequency”.</p>
    <div className="te-control-grid">
      <label>Frequency <output>{frequency.toLocaleString()} Hz</output>
        <input aria-label="Tone frequency in hertz" type="range" min="40" max="12000" step="1" value={frequency}
          onChange={event => setFrequency(Number(event.target.value))} />
      </label>
      <label>Waveform
        <select value={waveform} onChange={event => setWaveform(event.target.value as ToneWaveform)}>
          <option value="sine">Sine</option>
          <option value="triangle">Triangle</option>
          <option value="square">Square</option>
          <option value="sawtooth">Sawtooth</option>
        </select>
      </label>
      <label>Source amplitude <output>{amplitude}%</output>
        <input aria-label="Tone amplitude" type="range" min="1" max="30" value={amplitude}
          onChange={event => setAmplitude(Number(event.target.value))} />
      </label>
      <label>Loop segment <output>{duration} seconds</output>
        <input aria-label="Tone loop segment duration" type="range" min="4" max="30" value={duration}
          onChange={event => setDuration(Number(event.target.value))} />
      </label>
    </div>
    <button className="te-primary-action" type="button" onClick={() => void toggle()}>
      {active ? "Stop tone" : "Generate tone"}
    </button>
    <p className="te-disclaimer">Tones can be piercing even at modest digital gain. Start quietly, keep listening comfortable, and stop if uncomfortable. Software amplitude is not a dB SPL measurement.</p>
    {error && <p className="te-error" role="alert">{error}</p>}
  </section>;
}
