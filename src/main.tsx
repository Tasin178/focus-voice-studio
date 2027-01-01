import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { APP_VERSION } from "./app/version";
import { AudioEngine } from "./audio/AudioEngine";
import type { NoiseColor } from "./audio/noise";
import { FocusTimer } from "./timer/FocusTimer";
import { UpdateControl } from "./features/updates/UpdateControl";
import "./styles.css";

const descriptions: Record<NoiseColor, string> = {
  white: "Even energy across frequencies",
  pink: "Balanced, softer-sounding spectrum",
  brown: "Deeper spectrum · experimental"
};

function App() {
  const engine = useMemo(() => new AudioEngine(), []);
  const timer = useMemo(() => new FocusTimer(), []);
  const [active, setActive] = useState<NoiseColor[]>([]);
  const startingLayers = useRef(new Set<NoiseColor>());
  const [volume, setVolume] = useState(22);
  const [minutes, setMinutes] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60_000);
  const [timerStatus, setTimerStatus] = useState("idle");
  const [error, setError] = useState("");
  const [stopSoundOnComplete, setStopSoundOnComplete] = useState(false);
  const [customMode, setCustomMode] = useState(false);
  const [layerMix, setLayerMix] = useState<Record<NoiseColor, { gain: number; pan: number }>>({ white: { gain: 35, pan: 0 }, pink: { gain: 35, pan: 0 }, brown: { gain: 25, pan: 0 } });
  const [eq, setEq] = useState({ low: 0, mid: 0, high: 0 });
  const [compressor, setCompressor] = useState({ threshold: -12, ratio: 3 });
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      const state = timer.tick();
      setRemaining(state.remainingMs);
      setTimerStatus(state.status);
    }, 250);
    return () => { window.clearInterval(id); void engine.dispose(); };
  }, [engine, timer]);

  useEffect(() => {
    if (timerStatus === "completed" && stopSoundOnComplete && active.length > 0) {
      engine.stopAll();
      setActive([]);
    }
  }, [timerStatus, stopSoundOnComplete, active.length, engine]);

  const stopAllSounds = () => {
    engine.stopAll();
    setActive([]);
    setError("");
  };

  const toggle = async (color: NoiseColor) => {
    if (startingLayers.current.has(color)) return;
    setError("");
    if (active.includes(color)) {
      engine.stop(color);
      setActive(current => current.filter(item => item !== color));
      return;
    }
    startingLayers.current.add(color);
    try {
      await engine.play(color);
      // A global stop can cancel a layer while AudioContext is resuming.
      if (!engine.activeLayers.includes(color)) return;
      engine.setLayerGain(color, layerMix[color].gain / 100);
      engine.setLayerPan(color, layerMix[color].pan / 100);
      setActive(current => current.includes(color) ? current : [...current, color]);
    } catch {
      setError("Audio could not start. Try clicking Start again or check your browser audio settings.");
    } finally {
      startingLayers.current.delete(color);
    }
  };

  const updateMinutes = (value: number) => {
    setMinutes(value);
    try { timer.configure(value); setRemaining(value * 60_000); setTimerStatus("idle"); } catch { /* running timer */ }
  };

  const timerAction = () => {
    if (timerStatus === "running") timer.pause();
    else timer.start();
    const state = timer.state;
    setRemaining(state.remainingMs);
    setTimerStatus(state.status);
  };

  const format = (ms: number) => {
    const total = Math.ceil(ms / 1000);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="#" aria-label="Focus Voice Studio home"><span className="brand-mark">◒</span> focus<span>voice</span> studio</a>
      <div className="header-tools"><span className="version">{APP_VERSION}</span><a className="engine-link" href="./t-engine.html">T_Engine Lab ↗</a><UpdateControl /></div>
    </header>

    <section className="hero">
      <div className="eyebrow"><span className="pulse" /> YOUR PERSONAL SOUND SPACE</div>
      <h1>Make room for<br/><em>deep focus.</em></h1>
      <p>Shape the sounds around you. Find the background that feels right for the work ahead.</p>
    </section>

    <section className="studio panel">
      <div className="section-head"><div><div className="eyebrow">01 / SOUND STUDIO</div><h2>Your sound layers</h2></div><div className="studio-status"><span className="live">{active.length ? "● PLAYING" : "○ SILENCE"}</span><button className="silence-button" type="button" onClick={stopAllSounds} disabled={active.length === 0}>Silence all</button></div></div>
      <div className="noise-grid">
        {(["white", "pink", "brown"] as const).map(color => <article className={`noise-card ${active.includes(color) ? "selected" : ""}`} key={color}>
          <div className={`noise-symbol ${color}`} aria-hidden="true"><span/></div>
          <div className="noise-info"><h3>{color[0].toUpperCase() + color.slice(1)} noise</h3><p>{descriptions[color]}</p></div>
          <button className={active.includes(color) ? "toggle on" : "toggle"} onClick={() => void toggle(color)} aria-pressed={active.includes(color)}>{active.includes(color) ? "Stop" : "Play"}</button>
        </article>)}
      </div>
      <div className="custom-mode-head">
        <div><span className="eyebrow">CUSTOM MODE / T_ENGINE</span><h3>Build your own sound</h3><p>Mix layers independently and shape the output. Presets are starting points, not prescriptions.</p></div>
        <button type="button" className="quiet" aria-expanded={customMode} onClick={() => setCustomMode(value => !value)}>{customMode ? "Hide custom controls" : "Open custom mode"}</button>
      </div>
      {customMode && <div className="custom-mode">
        <div className="custom-layer-grid">
          {(["white", "pink", "brown"] as const).map(color => <div className="custom-layer" key={color}>
            <strong>{color[0].toUpperCase() + color.slice(1)} layer</strong>
            <label>Layer level <output>{layerMix[color].gain}%</output><input type="range" min="0" max="100" value={layerMix[color].gain} onChange={event => { const gain = Number(event.target.value); setLayerMix(current => ({ ...current, [color]: { ...current[color], gain } })); engine.setLayerGain(color, gain / 100); }} /></label>
            <label>Stereo pan <output>{layerMix[color].pan === 0 ? "Center" : layerMix[color].pan < 0 ? "L " + Math.abs(layerMix[color].pan) + "%" : "R " + layerMix[color].pan + "%"}</output><input type="range" min="-100" max="100" value={layerMix[color].pan} onChange={event => { const pan = Number(event.target.value); setLayerMix(current => ({ ...current, [color]: { ...current[color], pan } })); engine.setLayerPan(color, pan / 100); }} /></label>
          </div>)}
        </div>
        <div className="custom-presets"><span>Starting profiles</span>
          <button type="button" onClick={() => { setEq({ low: 0, mid: 0, high: 0 }); setCompressor({ threshold: -12, ratio: 3 }); engine.setEqualizer({ lowGainDb: 0, midGainDb: 0, highGainDb: 0 }); engine.setCompressor({ threshold: -12, ratio: 3 }); }}>Neutral</button>
          <button type="button" onClick={() => { setEq({ low: 3, mid: -1, high: -2 }); setCompressor({ threshold: -18, ratio: 2 }); engine.setEqualizer({ lowGainDb: 3, midGainDb: -1, highGainDb: -2 }); engine.setCompressor({ threshold: -18, ratio: 2 }); }}>Warm</button>
          <button type="button" onClick={() => { setEq({ low: -2, mid: 1, high: 3 }); setCompressor({ threshold: -10, ratio: 4 }); engine.setEqualizer({ lowGainDb: -2, midGainDb: 1, highGainDb: 3 }); engine.setCompressor({ threshold: -10, ratio: 4 }); }}>Airy</button>
          <button type="button" onClick={() => { setEq({ low: 2, mid: 1, high: -4 }); setCompressor({ threshold: -20, ratio: 2 }); engine.setEqualizer({ lowGainDb: 2, midGainDb: 1, highGainDb: -4 }); engine.setCompressor({ threshold: -20, ratio: 2 }); }}>Soft</button>
        </div>
        <div className="custom-dsp-grid">
          <label>Low frequency <output>{eq.low} dB</output><input type="range" min="-12" max="12" value={eq.low} onChange={event => { const low = Number(event.target.value); setEq(current => ({ ...current, low })); engine.setEqualizer({ lowGainDb: low }); }} /></label>
          <label>Mid frequency <output>{eq.mid} dB</output><input type="range" min="-12" max="12" value={eq.mid} onChange={event => { const mid = Number(event.target.value); setEq(current => ({ ...current, mid })); engine.setEqualizer({ midGainDb: mid }); }} /></label>
          <label>High frequency <output>{eq.high} dB</output><input type="range" min="-12" max="12" value={eq.high} onChange={event => { const high = Number(event.target.value); setEq(current => ({ ...current, high })); engine.setEqualizer({ highGainDb: high }); }} /></label>
          <label>Compressor threshold <output>{compressor.threshold} dB</output><input type="range" min="-36" max="0" value={compressor.threshold} onChange={event => { const threshold = Number(event.target.value); setCompressor(current => ({ ...current, threshold })); engine.setCompressor({ threshold }); }} /></label>
          <label>Compressor ratio <output>{compressor.ratio}:1</output><input type="range" min="1" max="12" step="0.5" value={compressor.ratio} onChange={event => { const ratio = Number(event.target.value); setCompressor(current => ({ ...current, ratio })); engine.setCompressor({ ratio }); }} /></label>
          <label className="custom-mute"><input type="checkbox" checked={muted} onChange={event => { setMuted(event.target.checked); engine.setMuted(event.target.checked); }} /> Mute master output</label>
        </div>
        <p className="custom-note">Layer levels, stereo pan, EQ and compression are real-time controls. Compression is not a calibrated hearing-safety limiter; keep device volume conservative.</p>
      </div>}
      <div className="mixer">
        <div><label htmlFor="volume">MASTER LEVEL</label><span>{volume}%</span></div>
        <input id="volume" type="range" min="0" max="70" value={volume} onChange={event => { const value = Number(event.target.value); setVolume(value); engine.setMasterVolume(value / 100); }} />
        <p>Comfort first. This is a device-volume control, not a calibrated dB measurement.</p>
      </div>
    </section>

    <section className="timer-panel panel">
      <div className="timer-copy"><div className="eyebrow">02 / FOCUS SESSION</div><h2>Time to settle in.</h2><p>A little structure. A lot of room to think.</p>
        <div className="timer-controls"><label htmlFor="duration">SESSION</label><select id="duration" value={minutes} disabled={timerStatus === "running"} onChange={event => updateMinutes(Number(event.target.value))}><option value="25">25 minutes</option><option value="50">50 minutes</option><option value="15">15 minutes</option><option value="45">45 minutes</option></select></div>
        <div className="timer-buttons"><button className="primary" onClick={timerAction}>{timerStatus === "running" ? "Pause session" : timerStatus === "paused" ? "Resume session" : "Start session"}</button><button className="quiet" onClick={() => { timer.reset(); setRemaining(minutes * 60_000); setTimerStatus("idle"); }}>Reset</button></div><label className="session-option"><input type="checkbox" checked={stopSoundOnComplete} onChange={event => setStopSoundOnComplete(event.target.checked)} /> Stop sounds when the session ends</label>
      </div>
      <div className="timer-display"><div className="timer-ring"><div><strong>{format(remaining)}</strong><span>{timerStatus === "running" ? "FOCUSING" : timerStatus === "completed" ? "COMPLETE" : "READY WHEN YOU ARE"}</span></div></div></div>
    </section>

    <section className="note"><span>✳</span><p><strong>A note on the science</strong><br/>Noise can help mask some distractions, but it does not cancel external sound and no sound is proven to boost focus for everyone. White and pink noise have limited, population-specific research; brown noise is experimental. Your response is personal.</p></section>
    {error && <p className="error" role="alert">{error}</p>}
    <footer><span>FOCUS VOICE STUDIO · {APP_VERSION}</span><span>LOCAL BY DESIGN · NO ACCOUNT NEEDED</span></footer>
  </main>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
