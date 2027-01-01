# T_Engine: hard acceptance contract

**Status: NOT COMPLETE.** The current three noise buttons and the existing basic mixer are not an acceptable final audio engine.

This document is an engineering gate, not a marketing roadmap. A milestone is complete only when its code, automated tests, documentation, and build evidence are committed. A control that is merely drawn in the UI does not count. A DSP feature that is not audible, parameter-validated, and tested does not count.

## Non-negotiable product architecture

- T_Engine is an independently reusable audio engine with its own standalone studio. It must not depend on Focus Voice UI, timer, routing, or app state.
- Keep the existing LEGO-style boundaries: source generators, processor modules, graph/runtime, platform output adapters, and UI are separate modules with typed contracts.
- The approachable Focus Voice player remains simple; the advanced workspace exposes real sound-design capability.
- The standalone self-contained HTML build remains a first-class deliverable. Core audio must work offline without CDN assets.
- Never claim cross-platform parity until each adapter has explicit capability coverage and tests.

## Hard acceptance gates

| Gate | Required result | Proof required |
|---|---|---|
| G0 — Architecture | Typed source, processor, layer, routing, automation, preset, diagnostics contracts; no DSP hidden in React components | Architecture tests, public API docs, dependency-boundary checks |
| G1 — Source library | At least 12 useful source families, including continuous noise, tonal/oscillator, multi-tone, modulation, and ambience/sample sources; custom user layers can be named and independently managed | Source registry tests, deterministic generation tests, catalogue UI tests |
| G2 — Real-time layer controls | Add/remove/rename/duplicate/reorder/solo/mute; independent gain, pan, fades, loop, playback rate, start/stop and crossfade | Runtime tests and interaction tests for every action |
| G3 — Generator shaping | Continuous spectral slope, filter type/cutoff/resonance, modulation depth/rate/shape, stereo width, seed and duration where applicable; changes must be audible during playback without restarting | DSP response tests plus live parameter automation tests |
| G4 — Modular processor graph | Insert, remove, reorder and configure processors per layer and on buses; minimum filters, EQ, compressor, saturation, tremolo, chorus, delay and reverb; typed routing and sends | Graph validation, cycle rejection, processor unit tests, signal-path integration tests |
| G5 — Automation | Parameter lanes with time/value curves, interpolation, looping, tempo-synced and free-running modulation; scheduling uses audio clock, not UI intervals | Deterministic scheduler tests, timing tolerance tests, cancellation and lifecycle tests |
| G6 — Presets and portability | Save, rename, duplicate, delete, import/export versioned JSON presets and complete scenes; validate untrusted imports and migrate schema versions | Round-trip, malformed-input, migration and compatibility tests |
| G7 — Analysis and diagnostics | Per-layer and master peak/RMS, clipping indication, spectrum analyser, CPU/load and latency diagnostics where platform permits | Known-signal measurement tests and performance benchmarks |
| G8 — Reliability and performance | No clicks on parameter changes, no stale layers after stop/dispose, bounded memory, stable long loops, no unhandled errors; AudioWorklet for DSP that profiling shows must leave the main thread | Soak tests, allocation/CPU benchmarks, lifecycle stress tests, browser integration tests |
| G9 — Platform and release parity | Web/PWA, standalone HTML, Windows and Android have documented feature matrices; background playback and lifecycle semantics are tested on native adapters | CI builds, adapter tests, real-device QA when available, release artifact verification |

## Release-blocking thresholds

1. No placeholder buttons, fake meters, inert sliders, or controls that only change React state.
2. Every numeric API rejects NaN and Infinity and validates documented ranges.
3. Every source and processor has at least one deterministic unit test; stochastic sources accept reproducible seeds.
4. Every graph mutation is atomic: invalid graphs leave the previous working graph intact.
5. Imported preset files are size-limited, versioned, schema-validated and cannot execute code.
6. No processor may silently clip or normalize away user intent; gain staging and clipping must be observable.
7. Parameter changes must be smoothed or use click-safe crossfades.
8. No claim of safe SPL from digital gain, a compressor, or a software meter without calibrated hardware.
9. No unsupported focus, ADHD, sleep, anxiety or medical efficacy claims.
10. No milestone is marked complete on code inspection alone: automated tests and a successful production build are mandatory.

## Delivery order

1. Source registry and genuinely useful source catalogue.
2. Real-time per-layer filter/modulation controls and layer management.
3. Processor graph and routing.
4. Automation and scene/preset persistence.
5. Analysis, profiling and soak reliability.
6. Platform parity and standalone/native packaging.

## Current honest baseline

The current testing build has 16 deterministic procedural source types (white/pink/brown/blue/violet/low-pass noise; sine/triangle/square/sawtooth oscillators; multi-tone and harmonic stacks; AM tone; frequency sweep; pulse train; sample-and-hold), a reusable `playProceduralSource` API, RMS-balanced core noise with peak headroom, and local audio-file import as bounded mono PCM. The engine exposes arbitrary PCM layers, gain/pan, mute/solo, duplicate/rename/reorder/remove, per-layer filters, and real per-layer delay, chorus, tremolo, saturation and convolution-reverb inserts with crossfaded live graph replacement. Gain/pan automation is scheduled on the Web Audio clock; the latest testing work adds finite looping lanes and beat-based scheduling with explicit tempo and bounded expansion. This improves the Web Audio adapter but does not yet prove matching Rust graph automation-lane behavior or browser/native adapter parity. Version-1 scene import/export preserves procedural source descriptors and restores those layers; imported local audio is represented as an external asset reference and must be re-imported after a fresh session. The studio provides live master peak/RMS and a 24-band spectrum view, retained-PCM accounting, and a discoverable standalone lab. This is a substantial alpha milestone, not a finished workstation: performance/soak evidence is still incomplete, Rust/WebAudio automation-lane parity has not been demonstrated, and native Android/Windows parity has not been demonstrated. G5 therefore remains partial rather than complete. Do not mark the related gates complete until those gaps are closed.
