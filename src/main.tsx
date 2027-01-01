import React, { useEffect, useMemo, useState } from "react";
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
  const [volume, setVolume] = useState(22);
  const [minutes, setMinutes] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60_000);
  const [timerStatus, setTimerStatus] = useState("idle");
  const [error, setError] = useState("");
  const [stopSoundOnComplete, setStopSoundOnComplete] = useState(false);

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
    setError("");
    try {
      if (active.includes(color)) {
        engine.stop(color);
        setActive(current => current.filter(item => item !== color));
      } else {
        await engine.play(color);
        setActive(current => [...current, color]);
      }
    } catch {
      setError("Audio could not start. Try clicking Start again or check your browser audio settings.");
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
      <div className="header-tools"><span className="version">{APP_VERSION}</span><UpdateControl /></div>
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
