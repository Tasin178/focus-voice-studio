# Sound engine module

The sound engine is a platform-neutral orchestration brick. It owns layer intent and delegates audio rendering to an injected `AudioOutput`.

## Public surface

- `start(color)`: generate and start a looped noise layer with a conservative fade-in.
- `stop(color, fade)` / `stopAll(fade)`: stop layers with a short fade.
- `setLayerGain(color, gain)`: control an individual layer.
- `setMasterGain(gain)`: set the bounded master level.
- `setMuted(muted)`: mute without losing the configured master level.
- `resume()` / `suspend()`: expose platform lifecycle hooks.
- `dispose()`: release the output and make the engine unusable.

## Bricks

- `AudioOutput.ts` defines the platform contract and public snapshot types.
- `SoundEngine.ts` owns orchestration, state, sample generation, and command validation.
- `WebAudioOutput.ts` owns browser AudioContext, buffer sources, gain nodes, fade scheduling, and master dynamics protection.
- `src/audio/noise.ts` remains the pure DSP generator and has no browser dependencies.

The existing `src/audio/AudioEngine.ts` is a compatibility facade for the current UI. New feature code should depend on `SoundEngine` and the output contract instead.

## Safety and lifecycle notes

The master level is clamped, each layer has an independent gain, starts fade in, stops fade out, and a dynamics compressor limits peaks when multiple layers are mixed. The compressor is not a calibrated loudness limiter and does not guarantee a safe SPL. Keep device volume conservative.

AudioContext creation remains lazy so browsers can enforce user-gesture playback rules. Native Android output is not implemented by this module; a future adapter can implement the same contract with Media3 without importing Web Audio into the domain engine.

## Validation still required

The module has contract-level unit tests, but a production-grade audio engine also needs spectral tests for every generator, browser/device matrix testing, long-duration soak tests, sleep/resume and device-change handling, and measured latency/CPU/memory profiling. Do not describe the DSP as Chromium-equivalent or production-certified until those checks exist.
