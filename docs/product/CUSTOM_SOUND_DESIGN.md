# Focus Voice custom sound design

## Product rule

The three noise-color buttons are starter sources, not the product's audio ceiling. Focus Voice must offer a low-friction listening path and a genuine custom sound-design path powered by T_Engine. Customization is a core capability, not a cosmetic advanced toggle.

## Current custom-mode milestone

The Focus Voice custom panel exposes live independent gain and stereo pan for white, pink, and experimental brown layers; master three-band EQ; compressor threshold and ratio; master mute; and neutral, warm, airy, and soft starting profiles. Layer settings are applied when a layer starts and remain editable during playback.

This is an initial real-time mixer, not yet full sound-design freedom.

## Target custom workspace

The target is a flexible multi-layer sound workstation where users can:

- Add, remove, rename, duplicate, reorder, solo, and mute layers.
- Choose procedural generators, imported local audio, and future platform-provided sources.
- Shape procedural noise continuously (spectral tilt, cutoff, resonance, filtering, modulation, stereo width, and deterministic seed where useful), rather than choosing only three fixed colors.
- Configure each layer's gain, pan, fades, looping, playback rate, start/stop behavior, and automation.
- Build a signal chain from modular processors: filters, EQ, dynamics, saturation, modulation, delay/reverb where appropriate, and routing/send buses.
- Draw or record automation curves and save reusable presets/scenes.
- Import/export user presets locally in a documented portable format.
- Inspect meters, spectrum, peak/RMS, clipping, CPU load, and output latency.
- Use an approachable guided mode while retaining an unrestricted custom workspace.

## Engineering principles

- T_Engine owns audio graph, DSP, scheduling, routing, state, and diagnostics. UI components must not implement audio processing.
- Expose typed processor and generator contracts so unrelated apps can register their own modules.
- Keep audio processing off the UI thread when DSP complexity or profiling justifies AudioWorklet; never claim real-time guarantees without measurements.
- Validate all parameter ranges and reject non-finite PCM. Smooth parameter changes to avoid clicks.
- Persist custom settings locally by default. No microphone capture or telemetry is required for custom mixing.
- Add DSP tests for response curves, spectral characteristics, automation timing, clipping, denormals, and lifecycle behavior.
- Keep safe defaults and make clear that software gain and compression are not calibrated SPL safety controls.

## Delivery sequence

1. **Mixer foundation (current):** independent layer level/pan, master EQ/compression, mute, and starter profiles.
2. **Generator freedom:** continuous noise shaping, oscillator/tonal sources, sample playback controls, and user-named layers.
3. **Signal-chain system:** insertable processors, routing, sends, and per-layer effect chains.
4. **Automation and presets:** editable curves, scenes, local preset save/import/export.
5. **Analysis and performance:** spectrum/meter tools, AudioWorklet DSP where justified, CPU/latency/soak validation.
6. **Cross-platform parity:** equivalent capabilities across browser, standalone HTML, Windows, and Android adapters, with documented platform limits.

The full target should not be declared complete merely because the current three noise sources have sliders.