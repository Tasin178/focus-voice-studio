# T_Engine WebAssembly adapter

This crate is a narrow unsafe FFI boundary around the safe, platform-neutral t_engine_core. It exports a mono-input/stereo-output graph instance for the browser AudioWorklet host. The JavaScript host allocates PCM buffers once; t_engine_process reuses the prebuilt graph and buffers.

## Build

Run rustup target add wasm32-unknown-unknown, then npm run build:wasm.

The build script places the generated module at src/engines/audio/t_engine_wasm_bg.wasm for Vite to bundle. Normal web builds emit WASM as an asset. Standalone builds use Vite's inline asset limit so the WASM bytes become a data URL embedded in the single HTML file; worklet source is embedded as a Blob module. No remote runtime or CDN is required.

## Current scope and boundaries

- The C ABI exposes graph construction descriptors for up to 64 layers, 32 buses, 128 sends and 1024 shared processor descriptors; processor kinds are gain, low-pass, high-pass, soft clip and delay.
- `t_engine_process_multi` accepts one mono input pointer per layer and emits interleaved stereo. `t_engine_schedule` and `t_engine_cancel_automation` expose sample-clock gain/pan automation.
- The legacy single-layer entry points remain for compatibility. Native Rust tests exercise the exported multi-layer ABI and automation path.
- The current AudioWorklet host still calls the legacy single-layer entry point; it has not yet been wired to configure graph descriptors or route multiple Web Audio inputs. This is an exposed ABI, not a completed browser graph integration.
- Unsafe C ABI code is isolated here. Core DSP remains forbid-unsafe-code.
- AudioWorklet requires a secure context (HTTPS or localhost).
- Browser lifecycle and screen-off playback remain host constraints; this adapter does not promise background playback.
- The TypeScript/Web Audio runtime remains the production fallback until feature parity, performance, lifecycle and browser integration tests pass.
