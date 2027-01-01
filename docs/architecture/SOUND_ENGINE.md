# T_Engine — reusable audio runtime

T_Engine is the audio platform inside Focus Voice Studio. It is intentionally not a tiny/simple sound helper. It is a self-contained, feature-rich runtime that can be mounted as its own application or reused by unrelated products such as games, ambient sound tools, meditation apps, editors, generators, and interactive media.

## Identity and public entry points

- Main class: T_Engine from src/engines/audio/T_Engine.ts
- Browser adapter: WebAudioOutput
- Public barrel: src/engines/audio/index.ts
- Compatibility class: SoundEngine remains available for the original Focus Voice Studio API.
- Standalone control application: t-engine.html, built with npm run build:t-engine.

The runtime accepts an injected AudioOutput, so its orchestration API does not depend on Web Audio. An Android/Media3 adapter, offline render adapter, test adapter, or another platform output can implement the same contract.

## Capabilities

- Arbitrary PCM playback using any string layer ID through playSamples; no noise-color limitation.
- Generated white, pink, and experimental brown noise through playNoise.
- Concurrent looped or one-shot layers, independent gain, stereo pan, fades, stop, and stop-all.
- Scheduled layer automation and active-layer crossfades.
- Master gain and mute, with a configurable cap.
- Three-band master EQ (low shelf, mid peak, high shelf).
- Configurable dynamics compressor.
- Preset application for master, EQ, compressor, and per-layer settings.
- Runtime snapshots, output diagnostics, and typed event subscriptions.
- Lazy AudioContext creation, suspend/resume, safe disposal, and cancellation of pending starts.

## Example

    import { T_Engine, WebAudioOutput } from "./engines/audio";

    const engine = new T_Engine(new WebAudioOutput(), {
      sampleRate: 48_000,
      masterGain: 0.22,
      maxMasterGain: 0.7,
      fadeInSeconds: 0.8
    });

    await engine.playNoise("pink");
    await engine.playSamples("ambience.rain", rainPcm, 48_000, {
      gain: 0.35,
      pan: -0.2,
      loop: true
    });

    engine.setEqualizer({ lowGainDb: 2, midGainDb: -1, highGainDb: 1 });
    engine.setCompressor({ threshold: -12, ratio: 5 });
    engine.setLayerGain("ambience.rain", 0.25, 0.5);
    engine.setLayerPan("ambience.rain", 0.3, 0.5);

    await engine.dispose();

## Safety and sound quality

The master default cap is 0.7 and the Web Audio output has a configurable dynamics compressor. Neither the compressor nor a software gain percentage is a calibrated SPL limiter. They do not guarantee safe sound pressure at the listener's ear. Keep device volume conservative and avoid automatic loudness increases.

Noise colors are convenience generators, not medical or performance treatments. Brown noise remains experimental. The browser adapter currently renders mono source buffers into stereo-panned layers; it does not yet provide spatial convolution, HRTF positioning, AudioWorklet DSP, streaming decode, or calibrated loudness measurement.

## Validation and release gate

Unit tests cover arbitrary PCM IDs, parameter bounds, events, one-shot lifecycle synchronization, cancellation, compatibility behavior, and preset application. Welch-style octave-band regression tests verify the approximate spectral slopes of white, pink, and brown noise. Release qualification still needs browser/device matrix checks, long-duration soak testing, suspend/resume checks on real devices, CPU/memory profiling, and measured latency tests. Do not describe the engine as certified or studio-grade until those checks have passed.
