import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { T_Engine, type TEnginePreset } from "./T_Engine";
import { WebAudioOutput } from "./WebAudioOutput";
import { WasmAudioWorkletAdapter, type TEngineGraphSpec } from "./WasmAudioWorkletAdapter";
import { TonalSourcePanel } from "./TonalSourcePanel";
import { AudioFileSourcePanel } from "./AudioFileSourcePanel";
import type { AudioEngineSnapshot, AudioOutputDiagnostics, LayerEffect, LayerFilterType } from "./AudioOutput";
import type { NoiseColor } from "../../audio/noise";
import "./T_EngineStudio.css";

const COLORS: NoiseColor[] = ["white", "pink", "brown"];

export function T_EngineStudio() {
  const engine = useMemo(() => new T_Engine(new WebAudioOutput()), []);
  const [snapshot, setSnapshot] = useState<AudioEngineSnapshot>(engine.snapshot);
  const [diagnostics, setDiagnostics] = useState<AudioOutputDiagnostics>(engine.diagnostics);
  const [master, setMaster] = useState(22);
  const [tilt, setTilt] = useState(0);
  const [low, setLow] = useState(0);
  const [mid, setMid] = useState(0);
  const [high, setHigh] = useState(0);
  const [threshold, setThreshold] = useState(-6);
  const [ratio, setRatio] = useState(12);
  const [fade, setFade] = useState(800);
  const [ramp, setRamp] = useState(80);
  const [selectedLayer, setSelectedLayer] = useState<string>("pink");
  const [layerGain, setLayerGain] = useState(100);
  const [pan, setPan] = useState(0);
  const [filterType, setFilterType] = useState<LayerFilterType>("lowpass");
  const [cutoff, setCutoff] = useState(4_000);
  const [resonance, setResonance] = useState(0.707);
  const [automationEndGain, setAutomationEndGain] = useState(65);
  const [automationEndPan, setAutomationEndPan] = useState(60);
  const [automationDuration, setAutomationDuration] = useState(8);
  const [renameTarget, setRenameTarget] = useState("");
  const [sceneMessage, setSceneMessage] = useState("");
  const [effectState, setEffectState] = useState({ delay: false, delayTime: 0.28, delayFeedback: 0.32, delayMix: 0.25, chorus: false, chorusRate: 0.8, chorusDepth: 0.008, chorusDelay: 18, tremolo: false, tremoloRate: 4, tremoloDepth: 0.25, saturation: 0, reverb: false, reverbDecay: 2.2, reverbMix: 0.2 });
  const [effectOrder, setEffectOrder] = useState(["delay", "chorus", "tremolo", "saturation", "reverb"]);
  const [error, setError] = useState("");
  const [wasmAdapter, setWasmAdapter] = useState<WasmAudioWorkletAdapter | null>(null);
  const [wasmStatus, setWasmStatus] = useState("Not started");

  useEffect(() => {
    const unsubscribe = engine.subscribe(event => setSnapshot(event.snapshot));
    const interval = window.setInterval(() => {
      setSnapshot(engine.snapshot);
      setDiagnostics(engine.diagnostics);
    }, 500);
    return () => {
      window.clearInterval(interval);
      unsubscribe();
      void engine.dispose();
    };
  }, [engine]);

  useEffect(() => () => wasmAdapter?.dispose(), [wasmAdapter]);

  const toggleWasmPreview = async () => {
    if (wasmAdapter) {
      wasmAdapter.dispose();
      setWasmAdapter(null);
      setWasmStatus("Stopped");
      return;
    }
    try {
      const graph: TEngineGraphSpec = {
        layers: [
          { id: 101, busId: 1, gain: 0.65, pan: -0.55, processors: [{ kind: "gain", gain: 0.8 }] },
          { id: 202, busId: 2, gain: 0.65, pan: 0.55, processors: [{ kind: "gain", gain: 0.8 }] },
          { id: 303, busId: 0, gain: 0.25, pan: 0, muted: true }
        ],
        buses: [{ id: 1, parentId: 0 }, { id: 2, parentId: 0 }, { id: 0 }],
        sends: [{ layerId: 101, busId: 2, level: 0.12 }]
      };
      const adapter = await WasmAudioWorkletAdapter.create({ graph });
      const analyser = adapter.context.createAnalyser();
      analyser.fftSize = 2048;
      adapter.connect(analyser);
      analyser.connect(adapter.context.destination);
      await adapter.startTestTone(220, 101);
      await adapter.startTestTone(330, 202);
      setWasmAdapter(adapter);
      window.setTimeout(() => {
        const samples = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        if (rms > 0.0001) setWasmStatus("WASM graph live · 2 layers · RMS " + rms.toFixed(4));
        else { setWasmStatus("WASM graph silent"); setError("The Rust graph produced no measurable browser audio output."); }
      }, 350);
      setWasmStatus("WASM graph initializing…");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "WASM AudioWorklet could not start.");
      setWasmStatus("Unavailable");
    }
  };

  const toggle = async (color: NoiseColor) => {
    setError("");
    setSelectedLayer(color);
    if (snapshot.activeLayers.includes(color)) { engine.stop(color); return; }
    try {
      await engine.playNoise(color, { fadeInSeconds: fade / 1000 });
      engine.setLayerGain(color, layerGain / 100, ramp / 1000);
      engine.setLayerPan(color, pan / 100, ramp / 1000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Audio could not start.");
    }
  };

  const moveEffect = (id: string, delta: number) => {
    setEffectOrder(order => {
      const current = order.indexOf(id);
      const target = current + delta;
      if (current < 0 || target < 0 || target >= order.length) return order;
      const next = [...order];
      const [effect] = next.splice(current, 1);
      next.splice(target, 0, effect);
      return next;
    });
  };

  const applyLayerEffects = () => {
    const available: Record<string, LayerEffect | undefined> = {
      delay: effectState.delay ? { id: "delay", type: "delay", timeSeconds: effectState.delayTime, feedback: effectState.delayFeedback, mix: effectState.delayMix } : undefined,
      chorus: effectState.chorus ? { id: "chorus", type: "chorus", rateHz: effectState.chorusRate, depth: effectState.chorusDepth, delayMs: effectState.chorusDelay } : undefined,
      tremolo: effectState.tremolo ? { id: "tremolo", type: "tremolo", rateHz: effectState.tremoloRate, depth: effectState.tremoloDepth } : undefined,
      saturation: effectState.saturation > 0 ? { id: "saturation", type: "saturation", amount: effectState.saturation } : undefined,
      reverb: effectState.reverb ? { id: "reverb", type: "reverb", decaySeconds: effectState.reverbDecay, mix: effectState.reverbMix } : undefined
    };
    const chain = effectOrder.flatMap(id => available[id] ? [available[id] as LayerEffect] : []);
    try {
      engine.setLayerEffects(selectedLayer, chain);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The effect chain could not be applied.");
    }
  };

  const renameSelectedLayer = async () => {
    try {
      await engine.renameLayer(selectedLayer, renameTarget);
      setSelectedLayer(renameTarget);
      setRenameTarget("");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The layer could not be renamed.");
    }
  };

  const runAutomation = () => {
    try {
      engine.scheduleLayerGain(selectedLayer, [
        { timeSeconds: 0, value: layerGain / 100 },
        { timeSeconds: automationDuration, value: automationEndGain / 100, curve: "linear" }
      ]);
      engine.scheduleLayerPan(selectedLayer, [
        { timeSeconds: 0, value: pan / 100 },
        { timeSeconds: automationDuration, value: automationEndPan / 100, curve: "linear" }
      ]);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Automation could not be scheduled.");
    }
  };

  const exportScene = () => {
    const blob = new Blob([engine.exportPreset("T_Engine scene")], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "t-engine-scene.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importScene = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const serialized = await file.text();
      const preset = JSON.parse(serialized) as TEnginePreset;
      const restoreResult = await engine.importScene(serialized);
      if (preset.masterGain !== undefined) setMaster(Math.round(preset.masterGain * 100));
      if (preset.spectralTiltDbPerOctave !== undefined) setTilt(preset.spectralTiltDbPerOctave);
      if (preset.equalizer) {
        if (preset.equalizer.lowGainDb !== undefined) setLow(preset.equalizer.lowGainDb);
        if (preset.equalizer.midGainDb !== undefined) setMid(preset.equalizer.midGainDb);
        if (preset.equalizer.highGainDb !== undefined) setHigh(preset.equalizer.highGainDb);
      }
      if (preset.compressor) {
        if (preset.compressor.threshold !== undefined) setThreshold(preset.compressor.threshold);
        if (preset.compressor.ratio !== undefined) setRatio(preset.compressor.ratio);
      }
      const firstLayer = Object.entries(preset.layers ?? {})[0];
      if (firstLayer) {
        const [id, settings] = firstLayer;
        setSelectedLayer(id);
        if (settings.gain !== undefined) setLayerGain(Math.round(settings.gain * 100));
        if (settings.pan !== undefined) setPan(Math.round(settings.pan * 100));
        if (settings.filter) {
          setFilterType(settings.filter.type);
          setCutoff(settings.filter.frequencyHz);
          setResonance(settings.filter.resonanceQ);
        }
        const importedEffects = settings.effects ?? [];
        const delay = importedEffects.find((effect): effect is Extract<LayerEffect, { type: "delay" }> => effect.type === "delay");
        const chorus = importedEffects.find((effect): effect is Extract<LayerEffect, { type: "chorus" }> => effect.type === "chorus");
        const tremolo = importedEffects.find((effect): effect is Extract<LayerEffect, { type: "tremolo" }> => effect.type === "tremolo");
        const saturation = importedEffects.find((effect): effect is Extract<LayerEffect, { type: "saturation" }> => effect.type === "saturation");
        const reverb = importedEffects.find((effect): effect is Extract<LayerEffect, { type: "reverb" }> => effect.type === "reverb");
        setEffectOrder([...importedEffects.map(effect => effect.id), ...["delay", "chorus", "tremolo", "saturation", "reverb"].filter(id => !importedEffects.some(effect => effect.id === id))]);
        setEffectState(state => ({
          ...state,
          delay: !!delay, delayTime: delay?.timeSeconds ?? state.delayTime,
          delayFeedback: delay?.feedback ?? state.delayFeedback, delayMix: delay?.mix ?? state.delayMix,
          chorus: !!chorus, chorusRate: chorus?.rateHz ?? state.chorusRate,
          chorusDepth: chorus?.depth ?? state.chorusDepth, chorusDelay: chorus?.delayMs ?? state.chorusDelay,
          tremolo: !!tremolo, tremoloRate: tremolo?.rateHz ?? state.tremoloRate,
          tremoloDepth: tremolo?.depth ?? state.tremoloDepth,
          saturation: saturation?.amount ?? 0,
          reverb: !!reverb, reverbDecay: reverb?.decaySeconds ?? state.reverbDecay,
          reverbMix: reverb?.mix ?? state.reverbMix
        }));
      }
      setError("");
      setSceneMessage(restoreResult.missingExternalAssets.length > 0
        ? "Procedural layers restored. Re-import these local audio assets: " + restoreResult.missingExternalAssets.join(", ")
        : "Scene settings and procedural source layers restored.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The scene could not be imported.");
    } finally {
      event.target.value = "";
    }
  };

  const selectPreset = (preset: "flat" | "warm" | "bright" | "dark") => {
    const settings = {
      flat: { lowGainDb: 0, midGainDb: 0, highGainDb: 0 },
      warm: { lowGainDb: 4, midGainDb: 0, highGainDb: -3 },
      bright: { lowGainDb: -2, midGainDb: 1, highGainDb: 4 },
      dark: { lowGainDb: 2, midGainDb: -1, highGainDb: -5 }
    }[preset];
    setLow(settings.lowGainDb); setMid(settings.midGainDb); setHigh(settings.highGainDb);
    engine.applyPreset({ equalizer: settings });
  };

  return <main className="te-shell">
    <header className="te-header">
      <div><span className="te-mark">T</span><div><h1>T_Engine</h1><p>Advanced audio runtime · standalone studio</p></div></div>
      <span className="te-status">{snapshot.status.toUpperCase()}</span>
    </header>
    <section className="te-intro">
      <span>ENGINE CONTROL ROOM</span>
      <h2>Shape every layer.<br/><em>Own the whole mix.</em></h2>
      <p>Independent layer playback, automation, stereo positioning, master processing and runtime diagnostics.</p>
    </section>
    <section className="te-panel">
      <div className="te-section-title"><div><small>00 / RUST BROWSER ADAPTER</small><h2>WASM AudioWorklet</h2></div><span className="te-chip">EXPERIMENTAL</span></div>
      <p className="te-generator-note">Run the Rust graph through a browser AudioWorklet using a local sine test source. This validates the WASM host boundary; it does not yet replace the TypeScript multi-layer playback engine.</p>
      <div className="te-presets"><button type="button" onClick={() => void toggleWasmPreview()}>{wasmAdapter ? "Stop WASM preview" : "Run WASM preview"}</button><span className="te-chip">{wasmStatus}</span></div>
    </section>
    <section className="te-panel">
      <div className="te-section-title"><div><small>01 / SOURCE LAYERS</small><h2>Sound bank</h2></div><button onClick={() => engine.stopAll()}>Stop all layers</button></div>
      <div className="te-sources">
        {COLORS.map(color => <button key={color} className={snapshot.activeLayers.includes(color) ? "te-source active" : "te-source"} onClick={() => void toggle(color)}>
          <span className={"te-wave " + color}>{color === "white" ? "≈" : color === "pink" ? "∿" : "〰"}</span>
          <strong>{color[0].toUpperCase() + color.slice(1)} noise</strong>
          <small>{snapshot.activeLayers.includes(color) ? "PLAYING · click to stop" : "Click to start"}</small>
        </button>)}
      </div>
      <div className="te-control-grid">
        <label>Selected layer
          <select value={selectedLayer} onChange={event => setSelectedLayer(event.target.value)}>
            {COLORS.map(color => <option value={color} key={color}>{color}</option>)}
            <option value="user-tone">user-tone</option>
            {snapshot.activeLayers.filter(id => !COLORS.includes(id as NoiseColor) && id !== "user-tone").map(id => <option value={id} key={id}>{id}</option>)}
          </select>
        </label>
        <label>Layer gain <output>{layerGain}%</output>
          <input type="range" min="0" max="100" value={layerGain} onChange={event => {
            const value = Number(event.target.value); setLayerGain(value);
            engine.setLayerGain(selectedLayer, value / 100, ramp / 1000);
          }} />
        </label>
        <label>Pan <output>{pan === 0 ? "Center" : pan < 0 ? "L " + Math.abs(pan) + "%" : "R " + pan + "%"}</output>
          <input type="range" min="-100" max="100" value={pan} onChange={event => {
            const value = Number(event.target.value); setPan(value);
            engine.setLayerPan(selectedLayer, value / 100, ramp / 1000);
          }} />
        </label>
      </div>
      <div className="te-control-grid te-secondary-controls">
        <label>Fade-in <output>{(fade / 1000).toFixed(2)} s</output>
          <input type="range" min="0" max="3000" step="50" value={fade} onChange={event => setFade(Number(event.target.value))} />
        </label>
        <label>Automation ramp <output>{(ramp / 1000).toFixed(2)} s</output>
          <input type="range" min="0" max="2000" step="20" value={ramp} onChange={event => setRamp(Number(event.target.value))} />
        </label>
      </div>
    </section>

    <section className="te-panel">
      <div className="te-section-title"><div><small>01A / LAYER MANAGEMENT</small><h2>Active layer rack</h2></div><span className="te-chip">{snapshot.activeLayers.length} ACTIVE</span></div>
      {snapshot.activeLayers.length === 0 && <p className="te-generator-note">Start a source to populate the layer rack. Layers can be muted, soloed, duplicated, renamed, reordered and removed independently.</p>}
      <div className="te-layer-rack">
        {snapshot.activeLayers.map((id, index) => <div className="te-layer-row" key={id}>
          <button type="button" className={selectedLayer === id ? "te-layer-name selected" : "te-layer-name"} onClick={() => setSelectedLayer(id)}>{id}</button>
          <button type="button" onClick={() => engine.setLayerMute(id, !engine.mutedLayerIds.includes(id))}>{engine.mutedLayerIds.includes(id) ? "Unmute" : "Mute"}</button>
          <button type="button" onClick={() => engine.setSoloLayer(engine.soloedLayerId === id ? null : id)}>{engine.soloedLayerId === id ? "Unsolo" : "Solo"}</button>
          <button type="button" onClick={() => void engine.duplicateLayer(id, id + ".copy." + Date.now())}>Duplicate</button>
          <button type="button" disabled={index === 0} onClick={() => engine.moveLayer(id, index - 1)}>↑</button>
          <button type="button" disabled={index === snapshot.activeLayers.length - 1} onClick={() => engine.moveLayer(id, index + 1)}>↓</button>
          <button type="button" onClick={() => engine.removeLayer(id)}>Remove</button>
        </div>)}
      </div>
      {snapshot.activeLayers.includes(selectedLayer) && <div className="te-rename-row">
        <input aria-label="New layer name" value={renameTarget} onChange={event => setRenameTarget(event.target.value)} placeholder="New layer name" maxLength={120} />
        <button type="button" disabled={!renameTarget.trim() || renameTarget === selectedLayer} onClick={() => void renameSelectedLayer()}>Rename selected layer</button>
      </div>}
      {engine.soloedLayerId && <p className="te-generator-note">Solo active: {engine.soloedLayerId}. Other layers are temporarily attenuated.</p>}
    </section>
    <section className="te-panel">
      <div className="te-section-title"><div><small>01D / MODULAR INSERTS</small><h2>Layer effect chain</h2></div><span className="te-chip">REAL DSP</span></div>
      <p className="te-generator-note">Build an ordered per-layer chain. Effects are instantiated as Web Audio nodes and can be changed during playback with a short gain crossfade.</p>
      <div className="te-effect-order">
        <strong>Processing order</strong>
        {effectOrder.map((id, index) => <div key={id}><span>{index + 1}. {id}</span>
          <button type="button" disabled={index === 0} onClick={() => moveEffect(id, -1)}>↑</button>
          <button type="button" disabled={index === effectOrder.length - 1} onClick={() => moveEffect(id, 1)}>↓</button>
        </div>)}
      </div>
      <div className="te-effect-grid">
        <label><input type="checkbox" checked={effectState.delay} onChange={event => setEffectState(state => ({ ...state, delay: event.target.checked }))} /> Delay echo</label>
        <label>Time <output>{effectState.delayTime.toFixed(2)} s</output><input type="range" min="0.01" max="2" step="0.01" value={effectState.delayTime} onChange={event => setEffectState(state => ({ ...state, delayTime: Number(event.target.value) }))} /></label>
        <label>Feedback <output>{Math.round(effectState.delayFeedback * 100)}%</output><input type="range" min="0" max="0.85" step="0.01" value={effectState.delayFeedback} onChange={event => setEffectState(state => ({ ...state, delayFeedback: Number(event.target.value) }))} /></label>
        <label>Wet mix <output>{Math.round(effectState.delayMix * 100)}%</output><input type="range" min="0" max="1" step="0.01" value={effectState.delayMix} onChange={event => setEffectState(state => ({ ...state, delayMix: Number(event.target.value) }))} /></label>
        <label><input type="checkbox" checked={effectState.chorus} onChange={event => setEffectState(state => ({ ...state, chorus: event.target.checked }))} /> Chorus</label>
        <label>Rate <output>{effectState.chorusRate.toFixed(2)} Hz</output><input type="range" min="0.05" max="8" step="0.05" value={effectState.chorusRate} onChange={event => setEffectState(state => ({ ...state, chorusRate: Number(event.target.value) }))} /></label>
        <label>Depth <output>{(effectState.chorusDepth * 1000).toFixed(1)} ms</output><input type="range" min="0" max="0.02" step="0.0005" value={effectState.chorusDepth} onChange={event => setEffectState(state => ({ ...state, chorusDepth: Number(event.target.value) }))} /></label>
        <label>Base delay <output>{effectState.chorusDelay} ms</output><input type="range" min="5" max="40" value={effectState.chorusDelay} onChange={event => setEffectState(state => ({ ...state, chorusDelay: Number(event.target.value) }))} /></label>
        <label><input type="checkbox" checked={effectState.tremolo} onChange={event => setEffectState(state => ({ ...state, tremolo: event.target.checked }))} /> Tremolo</label>
        <label>Rate <output>{effectState.tremoloRate.toFixed(1)} Hz</output><input type="range" min="0.05" max="20" step="0.1" value={effectState.tremoloRate} onChange={event => setEffectState(state => ({ ...state, tremoloRate: Number(event.target.value) }))} /></label>
        <label>Depth <output>{Math.round(effectState.tremoloDepth * 100)}%</output><input type="range" min="0" max="1" step="0.01" value={effectState.tremoloDepth} onChange={event => setEffectState(state => ({ ...state, tremoloDepth: Number(event.target.value) }))} /></label>
        <label>Saturation <output>{Math.round(effectState.saturation * 100)}%</output><input type="range" min="0" max="1" step="0.01" value={effectState.saturation} onChange={event => setEffectState(state => ({ ...state, saturation: Number(event.target.value) }))} /></label>
        <label><input type="checkbox" checked={effectState.reverb} onChange={event => setEffectState(state => ({ ...state, reverb: event.target.checked }))} /> Reverb</label>
        <label>Decay <output>{effectState.reverbDecay.toFixed(1)} s</output><input type="range" min="0.1" max="8" step="0.1" value={effectState.reverbDecay} onChange={event => setEffectState(state => ({ ...state, reverbDecay: Number(event.target.value) }))} /></label>
        <label>Wet mix <output>{Math.round(effectState.reverbMix * 100)}%</output><input type="range" min="0" max="1" step="0.01" value={effectState.reverbMix} onChange={event => setEffectState(state => ({ ...state, reverbMix: Number(event.target.value) }))} /></label>
      </div>
      <div className="te-presets">
        <button type="button" onClick={applyLayerEffects}>Apply effect chain to {selectedLayer}</button>
        <button type="button" onClick={() => { setEffectState(state => ({ ...state, delay: false, chorus: false, tremolo: false, saturation: 0, reverb: false })); engine.setLayerEffects(selectedLayer, []); }}>Clear chain</button>
      </div>
    </section>
    <TonalSourcePanel engine={engine} />
    <AudioFileSourcePanel engine={engine} />

    <section className="te-panel">
      <div className="te-section-title"><div><small>01C / PER-LAYER PROCESSING</small><h2>Filter designer</h2></div><span className="te-chip">LIVE DSP</span></div>
      <p className="te-generator-note">A real Web Audio filter is inserted into the selected layer's signal path. Set it before playback or change it while the layer is running.</p>
      <div className="te-control-grid">
        <label>Target layer
          <select value={selectedLayer} onChange={event => setSelectedLayer(event.target.value)}>
            {COLORS.map(color => <option value={color} key={color}>{color} noise</option>)}
            <option value="user-tone">User tone</option>
            {snapshot.activeLayers.filter(id => !COLORS.includes(id as NoiseColor) && id !== "user-tone").map(id => <option value={id} key={id}>{id}</option>)}
          </select>
        </label>
        <label>Filter type
          <select value={filterType} onChange={event => { const value = event.target.value as LayerFilterType; setFilterType(value); engine.setLayerFilter(selectedLayer, { type: value, frequencyHz: cutoff, resonanceQ: resonance }, ramp / 1000); }}>
            <option value="lowpass">Low-pass</option><option value="highpass">High-pass</option><option value="bandpass">Band-pass</option><option value="notch">Notch</option><option value="allpass">All-pass</option>
          </select>
        </label>
        <label>Cutoff / center <output>{cutoff.toLocaleString()} Hz</output>
          <input type="range" min="20" max="20000" step="10" value={cutoff} onChange={event => { const value = Number(event.target.value); setCutoff(value); engine.setLayerFilter(selectedLayer, { type: filterType, frequencyHz: value, resonanceQ: resonance }, ramp / 1000); }} />
        </label>
        <label>Resonance Q <output>{resonance.toFixed(2)}</output>
          <input type="range" min="0.1" max="24" step="0.01" value={resonance} onChange={event => { const value = Number(event.target.value); setResonance(value); engine.setLayerFilter(selectedLayer, { type: filterType, frequencyHz: cutoff, resonanceQ: value }, ramp / 1000); }} />
        </label>
      </div>
    </section>



    <section className="te-panel">
      <div className="te-section-title"><div><small>02 / MASTER BUS</small><h2>Output and EQ</h2></div><button onClick={() => engine.setMuted(!snapshot.muted)}>{snapshot.muted ? "Unmute" : "Mute"}</button></div>
      <label className="te-wide-control">Master gain <output>{master}%</output>
        <input type="range" min="0" max="70" value={master} onChange={event => {
          const value = Number(event.target.value); setMaster(value); engine.setMasterGain(value / 100);
        }} />
      </label>
      <label className="te-wide-control te-tilt-control">Spectral tilt <output>{tilt > 0 ? "+" : ""}{tilt.toFixed(1)} dB/oct</output>
        <input type="range" min="-6" max="6" step="0.1" value={tilt} onChange={event => {
          const value = Number(event.target.value); setTilt(value); engine.setSpectralTilt(value, 0.12);
        }} />
        <small>Negative = darker; positive = brighter. Pivoted around 1 kHz, with broad shelves at 250 Hz and 4 kHz.</small>
      </label>
      <div className="te-presets">{(["flat", "warm", "bright", "dark"] as const).map(preset =>
        <button key={preset} onClick={() => selectPreset(preset)}>{preset}</button>)}</div>
      <div className="te-eq-grid">
        <label>Low shelf <output>{low} dB</output>
          <input type="range" min="-12" max="12" value={low} onChange={event => {
            const value = Number(event.target.value); setLow(value); engine.setEqualizer({ lowGainDb: value });
          }} />
        </label>
        <label>Mid peak <output>{mid} dB</output>
          <input type="range" min="-12" max="12" value={mid} onChange={event => {
            const value = Number(event.target.value); setMid(value); engine.setEqualizer({ midGainDb: value });
          }} />
        </label>
        <label>High shelf <output>{high} dB</output>
          <input type="range" min="-12" max="12" value={high} onChange={event => {
            const value = Number(event.target.value); setHigh(value); engine.setEqualizer({ highGainDb: value });
          }} />
        </label>
      </div>
    </section>

    <section className="te-panel">
      <div className="te-section-title"><div><small>03 / DYNAMICS</small><h2>Compressor</h2></div><span className="te-chip">MASTER INSERT</span></div>
      <div className="te-eq-grid te-two-columns">
        <label>Threshold <output>{threshold} dB</output>
          <input type="range" min="-36" max="0" value={threshold} onChange={event => {
            const value = Number(event.target.value); setThreshold(value); engine.setCompressor({ threshold: value });
          }} />
        </label>
        <label>Ratio <output>{ratio}:1</output>
          <input type="range" min="1" max="20" value={ratio} onChange={event => {
            const value = Number(event.target.value); setRatio(value); engine.setCompressor({ ratio: value });
          }} />
        </label>
      </div>
      <p className="te-disclaimer">Dynamics compression is not a calibrated SPL limiter or a guarantee of safe listening volume.</p>
    </section>
    <section className="te-panel">
      <div className="te-section-title"><div><small>04A / AUDIO-CLOCK AUTOMATION</small><h2>Motion lanes</h2></div><span className="te-chip">SCHEDULED DSP</span></div>
      <p className="te-generator-note">Schedule gain and stereo movement against the Web Audio clock. These ramps run independently of React render timing and can be cancelled while the layer is active.</p>
      <div className="te-control-grid">
        <label>Target layer
          <select value={selectedLayer} onChange={event => setSelectedLayer(event.target.value)}>
            {COLORS.map(color => <option value={color} key={color}>{color} noise</option>)}
            <option value="user-tone">User tone</option>
            {selectedLayer !== "white" && selectedLayer !== "pink" && selectedLayer !== "brown" && selectedLayer !== "user-tone" &&
              <option value={selectedLayer}>{selectedLayer}</option>}
          </select>
        </label>
        <label>End gain <output>{automationEndGain}%</output>
          <input type="range" min="0" max="100" value={automationEndGain} onChange={event => setAutomationEndGain(Number(event.target.value))} />
        </label>
        <label>End pan <output>{automationEndPan < 0 ? "L " + Math.abs(automationEndPan) + "%" : automationEndPan > 0 ? "R " + automationEndPan + "%" : "Center"}</output>
          <input type="range" min="-100" max="100" value={automationEndPan} onChange={event => setAutomationEndPan(Number(event.target.value))} />
        </label>
        <label>Lane duration <output>{automationDuration} seconds</output>
          <input type="range" min="1" max="30" value={automationDuration} onChange={event => setAutomationDuration(Number(event.target.value))} />
        </label>
      </div>
      <div className="te-presets">
        <button type="button" onClick={runAutomation}>Schedule gain + pan lanes</button>
        <button type="button" onClick={() => engine.cancelLayerAutomation(selectedLayer)}>Cancel scheduled lanes</button>
      </div>
    </section>
    <section className="te-panel">
      <div className="te-section-title"><div><small>04 / SCENE PORTABILITY</small><h2>Save your sound</h2></div><span className="te-chip">JSON · V1</span></div>
      <p className="te-generator-note">Export the current engine settings and configured layer controls as a versioned scene file. Imports are size-limited and validated before application.</p>
      {sceneMessage && <p className="te-generator-note" role="status">{sceneMessage}</p>}
      <div className="te-presets">
        <button type="button" onClick={exportScene}>Export scene JSON</button>
        <button type="button" onClick={() => document.getElementById("t-engine-scene-import")?.click()}>Import scene JSON</button>
        <input id="t-engine-scene-import" type="file" accept="application/json,.json" onChange={event => void importScene(event)} style={{ display: "none" }} />
      </div>
    </section>
    <section className="te-panel te-diagnostics">
      <div className="te-section-title"><div><small>04 / RUNTIME</small><h2>Diagnostics</h2></div><span className="te-chip">LIVE</span></div>
      <div className="te-meter-readouts">
        <div><small>OUTPUT PEAK</small><strong>{diagnostics.peakLevel === undefined ? "—" : (diagnostics.peakLevel * 100).toFixed(1) + "%"}</strong></div>
        <div><small>OUTPUT RMS</small><strong>{diagnostics.rmsLevel === undefined ? "—" : (diagnostics.rmsLevel * 100).toFixed(1) + "%"}</strong></div>
      </div>
      <div className="te-spectrum" role="img" aria-label="Live 24-band master output spectrum">
        {(diagnostics.spectrum ?? []).map((value, index) => <span key={index} style={{ height: Math.max(2, value * 100) + "%" }} />)}
      </div>
      {!diagnostics.spectrum && <p className="te-disclaimer">Start audio playback to inspect the live spectrum. Meter values are digital signal levels, not calibrated sound pressure levels.</p>}
      <div className="te-stats">
        <div><small>OUTPUT STATE</small><strong>{diagnostics.state}</strong></div>
        <div><small>SAMPLE RATE</small><strong>{diagnostics.sampleRate ? diagnostics.sampleRate.toLocaleString() + " Hz" : "Not started"}</strong></div>
        <div><small>ACTIVE LAYERS</small><strong>{diagnostics.activeLayers}</strong></div>
        <div><small>RETAINED PCM</small><strong>{(engine.retainedSampleCount * 4 / 1_048_576).toFixed(1)} MB</strong></div>
        <div><small>BASE LATENCY</small><strong>{diagnostics.baseLatency === undefined ? "—" : Math.round(diagnostics.baseLatency * 1000) + " ms"}</strong></div>
      </div>
    </section>
    {error && <p className="te-error" role="alert">{error}</p>}
    <footer className="te-footer"><span>T_Engine · Focus Voice Studio</span><span>Reusable runtime · Web Audio adapter</span></footer>
  </main>;
}
