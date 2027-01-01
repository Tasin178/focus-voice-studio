# T_Engine WebAssembly adapter

This crate is a narrow unsafe FFI boundary around the safe, platform-neutral t_engine_core. It exports a mono-input/stereo-output graph instance for the browser AudioWorklet host. The JavaScript host allocates PCM buffers once; t_engine_process reuses the prebuilt graph and buffers.

## Build

Run rustup target add wasm32-unknown-unknown, then npm run build:wasm.

The build script places the generated module at src/engines/audio/t_engine_wasm_bg.wasm for Vite to bundle. Normal web builds emit WASM as an asset. Standalone builds use Vite's inline asset limit so the WASM bytes become a data URL embedded in the single HTML file; worklet source is embedded as a Blob module. No remote runtime or CDN is required.

## Current scope and boundaries

- The adapter currently exposes a single pass-through layer into a stereo master bus. It proves the WASM memory/AudioWorklet boundary, not full UI feature parity.
- The Rust graph already supports multiple layers, buses, sends, inserts and sample-clock gain/pan automation; expanding the FFI contract is the next adapter step.
- Unsafe C ABI code is isolated here. Core DSP remains forbid-unsafe-code.
- AudioWorklet requires a secure context (HTTPS or localhost).
- Browser lifecycle and screen-off playback remain host constraints; this adapter does not promise background playback.
- The TypeScript/Web Audio runtime remains the production fallback until feature parity, performance, lifecycle and browser integration tests pass.
