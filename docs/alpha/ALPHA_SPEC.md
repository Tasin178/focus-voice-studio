# Alpha Specification

Status: Alpha 0.1.0 implementation. Native packaging scaffolds and CI release jobs are present; device install and audio QA remain outstanding.

## 1. Alpha promise

A fast, attractive, local-first sound environment that generates accurately characterized noise, offers comfortable user control, and works offline. It does not claim universal focus improvement or noise cancellation.

## 2. P0 scope

### Sound
- White noise and pink noise.
- Brown noise clearly marked experimental.
- Silence.
- Master gain and per-layer gain.
- Smooth fade-in/out and click-free transitions.
- Preset selection and a custom mix.
- Basic visual level meter/spectrum (not a calibrated dB meter).
- Graceful AudioContext lifecycle and errors.

### Study tools
- 25/50/custom timer.
- Start, pause, resume, reset.
- Deadline-based timing with refresh recovery.
- Optional completion cue; voice prompts off by default.
- Local preferences and minimal session history.

### UI
- Responsive modern interface, dark and light themes.
- Sound Studio is the primary screen.
- Evidence labels: supported context / experimental / preference.
- Keyboard navigation, visible focus, screen-reader labels, reduced motion.

### Standalone
- One self-contained `focus-voice-studio.html`.
- No external network requests or CDN.
- Main sound engine, mixer, and timer work offline.
- Local open in Chrome and Edge tested with network disabled.
- Browser speech synthesis optional and capability-dependent.

## 3. Platform packaging

Every published release must contain exactly one Android APK, one Windows EXE installer, and one standalone self-contained HTML file. The packaging workflow builds these on platform-specific runners, validates the outputs, and publishes only when all three platform builds succeed.

- Windows uses Tauri 2 with the NSIS setup target.
- Android uses Capacitor 9 and currently produces an installable debug-signed alpha APK.
- The Android wrapper does not yet include native Media3 background playback, media notification controls, or validated screen-locked playback.
- Windows signing and a durable Android release keystore are not yet configured; no signing secrets belong in the repository.

## 4. Non-goals

Medical/ADHD claims; continuous AI coaching; cloud accounts/subscriptions/analytics; microphone-based environmental analysis; auto-volume adjustment from ambient mic; active noise cancellation; social/gamification; large third-party sound library.

## 5. Acceptance criteria

### DSP
- Welch PSD tests verify expected white/pink/brown slopes over documented bands and tolerances.
- No runaway brown-noise drift, DC offset, clipping, NaN/Inf, or discontinuities.
- Gain changes and crossfades pass listening QA without clicks.
- Seeded deterministic test path.

### Reliability
- 60-minute audio soak test without unbounded memory/CPU growth or unexpected stop.
- Repeated start/stop/preset changes do not leak AudioNodes/contexts.
- Timer correct across pause/resume, refresh, visibility changes.
- Unsupported features fail gracefully.

### Standalone
- Single HTML output <=700 KiB target.
- Zero network requests during core use.
- Offline local open in supported desktop browsers.
- Storage denial does not break audio or timer.

### Accessibility and safety
- Core use possible by keyboard.
- WCAG 2.2 AA audit on core screens.
- Reduced motion respected.
- Conservative initial gain, no sudden alerts, no false dB labels.
- Sound begins only after explicit user action.

### Packaging
- Windows NSIS installer installs, launches, and uninstalls cleanly in a Windows test VM.
- Android APK installs and launches on a supported Android device.
- Android background audio and notification controls are separate future acceptance tests.
- Exactly one APK, one EXE, and one standalone HTML are attached to a release, with SHA-256 checksums.
- Signing secrets remain outside the repository.

## 6. Definition of done

1. P0 tests pass.
2. A self-contained standalone HTML is attached to the GitHub prerelease.
3. Exactly one APK and one Windows EXE are attached to that same release.
4. The Windows installer and Android APK pass manual install/launch checks.
5. Evidence caveats and known limitations are published.
6. No critical crash, clipping, privacy, or timer correctness issues.

## 7. First coding sequence

1. Repository/tooling baseline and CI.
2. Pure deterministic noise algorithms.
3. PSD verification and safety guardrails.
4. Browser audio graph and mixer.
5. Minimal sound studio UI.
6. Timer and local persistence.
7. Single-file HTML build and offline tests.
8. Browser E2E and long audio soak.
9. Windows and Android package validation, including a native Android background-audio implementation.
