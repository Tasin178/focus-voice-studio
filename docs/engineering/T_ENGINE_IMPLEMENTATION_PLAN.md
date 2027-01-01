# T_Engine implementation plan

## Objective

Deliver T_Engine as an independently reusable, modular audio runtime with matching TypeScript and Rust behavior, a complete graph ABI, browser AudioWorklet execution, native Android and Windows output, portable scenes, and measured release evidence. The standalone offline HTML remains a first-class deliverable.

## Architecture and dependency direction

1. **DSP core (Rust, no platform dependencies):** deterministic sample/block processing, validated parameters, processor trait, processor registry, graph model, routing, buses, sends, and audio-clock automation.
2. **Parity contract:** versioned graph/processor ABI, canonical fixtures, deterministic seeded inputs, and golden output comparisons between Rust and TypeScript. Compare actual samples and processor state, not merely random streams.
3. **Browser adapter:** WASM bridge plus AudioWorklet. The worklet owns audio-thread processing; messages carry validated commands and timestamped automation. Offline HTML bundles all required code and assets.
4. **Native adapters:** Android foreground playback service with audio focus, notification/media controls, lifecycle recovery, and device route handling; Windows native output with explicit device selection and graceful device-loss recovery.
5. **Scene portability:** versioned scene schema, processor and routing state, automation, and content-addressed imported audio assets with import/export integrity checks.
6. **Evidence and release:** repeatable CPU, callback/block latency, allocation, underrun, and long-duration multi-layer soak tests. Build APK, EXE, and standalone HTML from one immutable commit; verify each artifact and publish SHA-256 manifest.

## Delivery sequence and acceptance gates

| Phase | Deliverable | Exit evidence |
|---|---|---|
| 0. Contract | Rust core crate and documented ABI/versioning rules | Rust unit tests; API invariants documented |
| 1. DSP parity | Matching processor implementations and fixtures | Sample-level differential tests across supported sample rates and edge cases |
| 2. Graph | Layers, processor chains, buses, sends, routing validation | Graph tests and Rust/TS graph parity fixtures |
| 3. Automation | Loopable lanes, tempo sync, interpolation, audio-clock scheduling | Deterministic timing and loop-boundary tests |
| 4. Browser | WASM + AudioWorklet adapter | Offline standalone integration test and actual worklet render evidence |
| 5. Android | Native foreground service and lifecycle integration | Device/emulator playback, background, interruption and recovery tests |
| 6. Windows | Native audio output adapter | Device playback, device change/loss and recovery tests |
| 7. Portability | Complete scene and asset package | Round-trip import/export with hashes and missing-asset diagnostics |
| 8. Qualification | Performance and soak suite | Published reproducible metrics and no unexplained underruns/leaks |
| 9. Release | Same-commit APK, EXE, HTML and checksums | Workflow proves common source SHA, validates exactly one of each artifact and verifies manifest |

## Engineering rules

- Keep the DSP core independent of Tauri, browser APIs, and platform audio APIs.
- Keep platform I/O behind narrow adapter traits; do not put device work on the DSP callback.
- Avoid allocation, locks, logging, and unbounded work in the real-time render path.
- Validate graph mutations off the audio thread and publish immutable render snapshots.
- Treat unsupported processors, schema versions, and missing assets as explicit errors; never silently drop scene data.
- Every parity claim must be backed by fixtures and executable comparisons.
- Every release gate remains **not met** until its stated evidence exists and passes in CI or on documented target hardware.

## Current baseline

The existing TypeScript runtime and WebAudio output provide layer playback and a master effects chain. The current Tauri Rust entry point is only a shell; no Rust DSP core or native audio backend is yet established. Android foreground playback and Windows native audio output therefore remain separate implementation phases, not implied by packaging success.
