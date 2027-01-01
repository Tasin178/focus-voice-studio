# T_Engine WebAssembly adapter

This crate is a narrow unsafe FFI boundary around the safe, platform-neutral t_engine_core. It exports a configurable multi-layer graph instance for the browser AudioWorklet host. The JavaScript host builds bounded layer, bus, send and processor descriptors before playback, then allocates reusable PCM and pointer buffers for block processing.

## Build

Run rustup target add wasm32-unknown-unknown, then npm run build:wasm.

The build script places the generated module at src/engines/audio/t_engine_wasm_bg.wasm for Vite to bundle. Normal web builds emit WASM as an asset. Standalone builds use Vite's inline asset limit so the WASM bytes become a data URL embedded in the single HTML file; worklet source is embedded as a Blob module. No remote runtime or CDN is required.

## Current scope and boundaries

- The C ABI exposes graph construction descriptors for up to 64 layers, 32 buses, 128 sends and 1024 shared processor descriptors; processor kinds are gain, low-pass, high-pass, soft clip and delay.
- `t_engine_process_multi` accepts one mono input pointer per layer and emits interleaved stereo. `t_engine_schedule` and `t_engine_cancel_automation` expose sample-clock gain/pan automation.
- The legacy single-layer entry points remain for compatibility. Native Rust tests exercise the exported multi-layer ABI and automation path.
- The AudioWorklet host configures the graph ABI and exposes one Web Audio input per layer. It copies each input into preallocated WASM memory and calls `t_engine_process_multi` for interleaved stereo output; the legacy single-layer entry points remain for compatibility.
- `WasmAudioWorkletAdapter` loads the embedded WASM data URL on the main thread and passes the bytes to the worklet. The worklet does not rely on `fetch`, which is not available in all AudioWorkletGlobalScope implementations.
- CI opens the generated T_Engine standalone HTML with `file://` in headless Chromium while HTTP(S) requests are blocked. It starts two independent oscillator layers through a graph containing buses, a send and layer processors, then asserts measurable output (`RMS > 0.0001`).
- Unsafe C ABI code is isolated here. Core DSP remains forbid-unsafe-code.
- AudioWorklet requires a secure context (HTTPS or localhost).
- Browser lifecycle and screen-off playback remain host constraints; this adapter does not promise background playback.
- The TypeScript/Web Audio runtime remains the production fallback until feature parity, performance, lifecycle and browser integration tests pass.
