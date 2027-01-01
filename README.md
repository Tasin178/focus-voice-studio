# Focus Voice Studio

A local-first sound-masking and concentration environment. The app generates adjustable background noise, optional environmental soundscapes, focus timers, and sparse optional voice cues.

## Product principles
- Noise masking is the primary feature; voice prompts are optional and off by default.
- White and pink noise are core presets; brown noise is experimental; silence is a first-class option.
- No universal focus-enhancement, medical, or noise-cancellation claims.
- Standalone `focus-voice-studio.html` is a mandatory offline deliverable.
- Shared TypeScript core, with web/PWA, Windows installer (.exe), and Android APK/AAB targets.

## Current phase
**Alpha 0.1.0 implementation is underway** on the `alpha/0.1.0` branch. The first web/standalone sound studio scaffold and initial tests are in place; build and runtime validation are still pending.

- [Scientific evidence and safety](docs/research/SCIENTIFIC_EVIDENCE.md)
- [Architecture and engineering plan](docs/architecture/ARCHITECTURE.md)
- [Alpha scope and acceptance criteria](docs/alpha/ALPHA_SPEC.md)

## Planned deliverables
- One self-contained offline `focus-voice-studio.html`.
- Web/PWA.
- Windows Tauri 2 NSIS setup `.exe` (MSI optional).
- Android Capacitor 9 app with native Media3 background playback; signed APK for direct installation and AAB for store distribution when ready.

## Evidence policy
A 2024 meta-analysis found small, population-specific effects of white/pink noise in youth with ADHD/elevated attention symptoms, while comparison groups without those symptoms showed a small negative effect; no eligible brown-noise studies were identified. Individual responses and tasks vary. Masking reduces the perceptual salience of some sounds; it does not physically remove or cancel noise.

## Development principles
Strict TypeScript, reproducible dependency lockfile, tested DSP and timer state machines, accessible UI, local-first privacy, least-privilege GitHub Actions, checksums and artifact provenance for releases.

License to be selected before the first public release.
