import { useState, type ChangeEvent } from "react";
import { T_Engine } from "./T_Engine";

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_DURATION_SECONDS = 120;
const MAX_DECODED_SAMPLES = 8_000_000;

/** Decodes a local audio file to mono PCM; the file is never uploaded. */
export function AudioFileSourcePanel({ engine }: { engine: T_Engine }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setMessage("");
    if (file.size > MAX_FILE_BYTES) {
      setError("Choose an audio file smaller than 50 MB.");
      event.target.value = "";
      return;
    }
    setBusy(true);
    let context: AudioContext | null = null;
    try {
      if (typeof AudioContext === "undefined") throw new Error("Audio file decoding is not supported in this browser.");
      context = new AudioContext();
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (decoded.duration > MAX_DURATION_SECONDS) throw new RangeError("Audio files must be 120 seconds or shorter.");
      if (decoded.length > MAX_DECODED_SAMPLES) throw new RangeError("The decoded mono audio buffer would exceed the 32 MB PCM limit.");
      if (decoded.sampleRate < 8_000 || decoded.sampleRate > 192_000) throw new RangeError("The decoded sample rate is outside the supported range.");
      const mono = new Float32Array(decoded.length);
      for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
        const data = decoded.getChannelData(channel);
        for (let index = 0; index < mono.length; index++) mono[index] += data[index] / decoded.numberOfChannels;
      }
      for (let index = 0; index < mono.length; index++) mono[index] = Math.max(-1, Math.min(1, mono[index]));
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 48) || "audio";
      const layerId = "sample-" + safeName + "-" + Date.now();
      await engine.playSamples(layerId, mono, decoded.sampleRate, {
        gain: 0.8, fadeInSeconds: 0.08, loop: true
      });
      engine.registerExternalSource(layerId, file.name);
      setMessage("Loaded " + file.name + " as layer " + layerId + ". It stays on this device.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The audio file could not be decoded.");
    } finally {
      if (context && context.state !== "closed") await context.close();
      setBusy(false);
      event.target.value = "";
    }
  };

  return <section className="te-panel">
    <div className="te-section-title">
      <div><small>01E / LOCAL AUDIO ASSETS</small><h2>Import an audio layer</h2></div>
      <span className="te-chip">LOCAL ONLY</span>
    </div>
    <p className="te-generator-note">Load a local audio file as its own loopable PCM layer. Supported formats depend on your browser's decoder. Files are decoded locally and are not uploaded.</p>
    <label className="te-file-picker">
      <span>{busy ? "Decoding audio…" : "Choose audio file"}</span>
      <input type="file" accept="audio/*,.wav,.mp3,.ogg,.m4a,.flac" disabled={busy} onChange={event => void importFile(event)} />
    </label>
    <p className="te-disclaimer">Limit: 50 MB and 120 seconds. Imported audio is kept in engine memory for the current session; the JSON scene export does not embed audio file data.</p>
    {message && <p className="te-generator-note" role="status">{message}</p>}
    {error && <p className="te-error" role="alert">{error}</p>}
  </section>;
}
