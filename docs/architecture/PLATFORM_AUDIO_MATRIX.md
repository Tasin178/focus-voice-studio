# Platform audio capability matrix

**Status: feature parity is not proven.** The current runtime uses the Web Audio API through WebAudioOutput. The AudioOutput contract permits native adapters, but no Android Media3/foreground-service adapter is currently present in the repository.

| Target | Current audio path | Offline | Screen-off/background guarantee | Notes |
|---|---|---|---|---|
| Web browser | WebAudioOutput in browser AudioContext | Yes, for bundled app/core sources | No; browser lifecycle and power policies apply | Most direct reference implementation |
| PWA | Same WebAudioOutput | Yes after app assets are cached | No; installability does not guarantee uninterrupted audio | Must test each supported browser/OS |
| Standalone single-file HTML | Bundled WebAudioOutput and embedded app assets | Yes for built-in generators | No; same browser lifecycle constraints | No CDN dependency for the core audio engine |
| Windows Tauri 2 | WebAudioOutput in the Tauri webview | Yes | Not guaranteed across app suspension/system sleep | NSIS packaging exists; no separate native DSP backend |
| Android Capacitor 9 | WebAudioOutput in the Capacitor WebView | Yes for bundled app/core sources | **Not guaranteed**; no native foreground audio service/Media3 adapter is currently checked in | APK packaging alone is not background-playback QA |

## Shared capabilities

The Web Audio path currently supports:
- Independent PCM layers with gain, pan, fades, mute/solo and lifecycle controls.
- Sixteen procedural source families plus local file decoding into session-only PCM layers.
- Per-layer filters and delay, chorus, tremolo, saturation and convolution reverb.
- AudioContext-clock gain/pan automation.
- Versioned engine settings/scenes, procedural source restoration and external asset references.
- Master peak/RMS and spectrum analysis.

These capabilities describe the Web Audio implementation. They must not be interpreted as verified native feature parity.

## Release blockers

1. Android requires a native foreground playback service (for example, Media3) if reliable screen-off/background audio is a product requirement.
2. Each target requires explicit capability tests for start/stop, suspend/resume, route changes, audio focus/interruption, device sleep, Bluetooth output and app lifecycle.
3. Windows and Android package jobs prove compilation/packaging only; they do not prove device playback or parity.
4. No platform may claim calibrated SPL safety from digital gain or analyser readings.
5. The AudioOutput abstraction must remain the boundary for future native adapters; platform-specific code must not leak into T_Engine orchestration.

## Evidence required before parity claims

- Automated adapter tests on each supported target.
- Real-device tests for Android and Windows covering background/screen-off, interruptions and route changes.
- Verified release APK and EXE from the same commit as the standalone HTML.
- Documented unsupported features and fallbacks in the app UI and release notes.
