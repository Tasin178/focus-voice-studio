# Focus Voice Studio 0.1.0 Alpha

This is an early, installable alpha of the local-first Focus Voice Studio.

## Included
- Shared React and TypeScript application.
- White, pink, and experimental brown noise generation.
- Web Audio playback controls and master level control.
- Focus timer with start, pause, resume, and reset.
- Standalone, self-contained HTML build.
- Windows desktop shell packaged as a Tauri 2 NSIS setup executable.
- Android shell packaged as a Capacitor 9 APK.

## Download assets
Every alpha release contains exactly three project assets:
- `focus-voice-studio.apk`
- `focus-voice-studio.exe`
- `focus-voice-studio.html`

## Important alpha limitations
- The Android APK is debug-signed for direct testing. It is not a Play Store-signed release.
- Android currently runs the shared app inside a Capacitor WebView. Reliable screen-off/background playback, media notifications and transport controls, audio focus, and headset-disconnect handling are not implemented; those require the planned native Media3 service.
- The Windows installer is not Authenticode-signed and may display a SmartScreen warning.
- DSP spectral validation, long-duration audio soak testing, manual offline browser QA, and native device QA are still outstanding.
- Brown noise is experimental; there is no evidence that it is universally better for focus.
- This app does not cancel physical noise or make medical or universal focus-improvement claims.

Use a conservative listening level. Do not rely on the app to mask alarms or other safety-critical sounds.
