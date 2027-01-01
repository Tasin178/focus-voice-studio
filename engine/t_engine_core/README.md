# T_Engine Core (Rust)

This crate is the first native-language foundation for T_Engine. It is intentionally
platform-neutral and independent of Focus Voice Studio.

## Current scope

- Bounded mono PCM generation with deterministic seeded noise.
- Mulberry32 PRNG stream aligned with the TypeScript procedural-source RNG; a shared golden-vector test guards the sequence. Full per-source PCM parity is still an open gate.
- White, pink, brown, blue and violet noise approximations.
- Sine, triangle, square and sawtooth oscillators.
- Multi-tone, frequency sweep, amplitude modulation, pulse train and sample-and-hold.
- Low-pass noise, peak/RMS analysis, gain and peak limiting helpers.
- Explicit sample-rate, duration, frequency, amplitude and allocation-budget validation.
- Safe Rust only; no device I/O, UI, global state, or Focus Voice dependency.

This is an incremental port, not yet a replacement for the TypeScript runtime. The
existing TypeScript/Web Audio implementation remains authoritative for production
playback until parity tests and platform adapters are complete.

## Build and test

```sh
cargo fmt --manifest-path engine/t_engine_core/Cargo.toml -- --check
cargo clippy --manifest-path engine/t_engine_core/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path engine/t_engine_core/Cargo.toml
```

## Boundaries

- Core DSP: `t_engine_core` (this crate).
- Real-time graph and device lifecycle: separate runtime crate, planned.
- Browser host: WebAssembly module plus AudioWorklet adapter, planned.
- Android and Windows output: native adapters, planned.
- React studio: client of a stable engine interface, never a dependency of the core.

No audio callback, file I/O, UI event loop, or network operation belongs in this crate.
