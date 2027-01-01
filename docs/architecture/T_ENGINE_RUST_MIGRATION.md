# T_Engine Rust migration

**Status: In progress — Rust graph is exposed through the WASM ABI and connected to a multi-input AudioWorklet; offline standalone multi-layer playback is exercised in Chromium CI. Production cutover remains blocked on parity, performance, lifecycle and native-adapter validation.** This migration is incremental. It does
not remove the TypeScript implementation or change the release baseline until the
Rust implementation has parity evidence and working host adapters.

## Architectural decision

T_Engine Core is implemented in Rust and remains independent of Focus Voice Studio.
The React/TypeScript application remains the UI/client layer. Host-specific audio
I/O belongs in adapters rather than in the core crate.

```text
Focus Voice UI (React / TypeScript)
             |
     versioned engine contract
             |
       T_Engine Core (Rust)
       /       |        \
   DSP      sources    scene model
             |
     T_Engine Runtime (Rust, planned)
             |
    +--------+---------+
    |        |         |
   WASM   Android    Windows
 AudioWorklet  native  native
 ```

## Migration phases

1. **Foundation (started):** standalone Rust crate, safe deterministic source
   rendering, DSP primitives, validation, memory bounds, contract tests and CI.
2. **Parity layer:** port every TypeScript source family and create shared golden
   vectors with explicit float tolerances; document intentional algorithm differences.
3. **Runtime graph:** layers, gain/pan, filters, inserts, buses, sends, graph validation,
   automation and diagnostics in platform-neutral Rust modules.
4. **Browser adapter:** compile core for WebAssembly and connect the complete bounded
   graph through a multi-input AudioWorklet. The self-contained HTML build embeds the
   WASM bytes and worklet source and is exercised offline in a real browser.
5. **Native adapters:** Windows device output and Android native foreground playback
   service. Browser/WebView audio must not be described as guaranteed background audio.
6. **Cutover:** switch clients only after parity, latency, CPU, lifecycle, soak and
   packaging gates pass. Keep a rollback path until at least one stable release.

## Non-negotiable invariants

- No dependency from Rust core to React, Tauri, Capacitor, Focus Voice app state, or a
  specific audio device API.
- No allocations, locks, blocking I/O, logging, or unbounded work in a real-time callback.
- Validate all untrusted configuration before mutating live graphs.
- Bounded memory and explicit limits for rendering, layers, retained samples and imports.
- Version public contracts and scene formats; preserve compatibility through migrations.
- Do not claim parity, native background playback, performance improvements, or release
  readiness without executable tests and build evidence.
- Keep the standalone self-contained HTML deliverable as a first-class output.

## Current phase-1 acceptance

- [x] Rust crate with `rlib` and `cdylib` outputs.
- [x] Safe Rust-only deterministic source renderer and DSP primitives.
- [x] Input validation and an 8-million-sample render budget.
- [x] Contract tests for determinism, finite bounded samples, invalid input and DSP helpers.
- [x] CI formatting, Clippy and Rust core tests.
- [x] Validated Rust graph baseline with routing, inserts, sends and automation tests.
- [x] WASM adapter compiles in CI; T_Engine standalone bundle includes inline WASM and AudioWorklet source.
- [ ] Cross-language golden-vector parity with TypeScript.
- [x] Expand WASM FFI to configure layers, buses, sends, processor chains and sample-clock automation.
- [x] Connect multiple independent Web Audio inputs to the Rust graph through AudioWorklet.
- [x] Prove multi-layer output from the self-contained T_Engine HTML in Chromium using `file://` with HTTP(S) blocked.
- [ ] Cross-language golden-vector parity with TypeScript.
- [ ] Native audio adapters.
