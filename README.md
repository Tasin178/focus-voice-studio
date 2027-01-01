# Focus Voice Studio

A local-first sound-masking and concentration environment. The app generates adjustable background noise and includes a focus timer. Voice prompts are optional and off by default.

## Product principles
- Noise masking is the primary feature; silence is a first-class option.
- White and pink noise are core presets; brown noise is experimental.
- No universal focus-enhancement, medical, or noise-cancellation claims.
- The standalone focus-voice-studio.html is self-contained and intended to work offline.
- One shared TypeScript codebase feeds the browser app, Windows desktop shell, and Android shell.

## Current release line
The published baseline is v0.1.0-alpha.1. The next target is **v0.1.5-alpha.1**, with development on the single long-lived testing branch and promotion to main through the existing pull request.

Each GitHub alpha release contains exactly these three project assets:
1. focus-voice-studio.apk — Android install package (debug-signed for alpha testing).
2. focus-voice-studio.exe — Windows NSIS setup installer (not Authenticode-signed).
3. focus-voice-studio.html — single-file offline browser version.

A tag-driven GitHub Actions workflow builds all three independently, validates the outputs, calculates SHA-256 checksums, and publishes only when all three builds succeed.

## Audio platform: T_Engine
T_Engine is a feature-rich reusable audio runtime, not a Focus Voice-only noise helper. It supports arbitrary PCM layers, independent gain and stereo pan, fades, scheduled automation, crossfades, master EQ, dynamics compression, presets, snapshots, diagnostics, and event subscriptions. It has its own standalone control-room app at t-engine.html.

Build the standalone engine app with:

    npm run build:t-engine

The T_Engine Studio is a developer-facing control surface; the Focus Voice Studio interface remains intentionally focused on the core listening experience.

## Alpha limitations
- White, pink, and brown generators now have octave-band spectral regression tests; long-duration audio soak testing and device/browser QA remain outstanding.
- The Android package currently hosts the web app in a Capacitor WebView. Reliable screen-off/background playback, media notification controls, audio focus handling, and headset-disconnect behavior require the planned native Media3 service and are not claimed in this alpha.
- The Windows installer is unsigned. Windows may show a SmartScreen warning.
- The Android APK is debug-signed for direct alpha installation; it is not a Play Store release.
- The standalone HTML is designed to work offline; manual browser/audio smoke testing remains necessary.
- Brown noise is experimental and should not be described as scientifically superior.

## Product planning, research, and architecture
- [Branching and release policy](docs/development/BRANCHING_AND_RELEASE_POLICY.md)
- [Long-term product roadmap](docs/product/LONG_TERM_ROADMAP.md)
- [User journey and market research](docs/research/USER_JOURNEY_AND_MARKET_RESEARCH.md)
- [Scientific evidence and safety](docs/research/SCIENTIFIC_EVIDENCE.md)
- [Architecture and engineering plan](docs/architecture/ARCHITECTURE.md)
- [Module blueprint](docs/architecture/MODULE_BLUEPRINT.md)
- [T_Engine architecture](docs/architecture/SOUND_ENGINE.md)
- [Update service architecture](docs/architecture/UPDATE_SERVICE.md)
- [Alpha scope and acceptance criteria](docs/alpha/ALPHA_SPEC.md)
- [Original 0.1.0 alpha release notes](docs/alpha/RELEASE_NOTES.md)
- [0.1.5 alpha release plan](docs/release/0.1.5-ALPHA.md)
- [Release asset contract](docs/release/RELEASE_CONTRACT.md)

## Development
Node.js 26 or newer is required by the current toolchain.

    npm install
    npm run dev
    npm run typecheck
    npm test
    npm run build
    npm run build:standalone
    npm run build:t-engine

Android development uses Capacitor 9: run npm run android:add once, then npm run android:sync after web changes. Windows packaging uses Tauri 2: run npm run build:windows on Windows with Rust installed.

## Evidence policy
A 2024 meta-analysis found small, population-specific effects of white/pink noise in youth with ADHD/elevated attention symptoms, while comparison groups without those symptoms showed a small negative effect; no eligible brown-noise studies were identified. Individual responses and tasks vary. Masking reduces the perceptual salience of some sounds; it does not physically remove or cancel noise.

## License
No project license has been selected yet. All rights remain with the copyright holder; do not assume the source is licensed for redistribution or modification.
