# Architecture and Engineering Plan

Status: pre-alpha architecture. Pin exact stable package versions and lockfile at bootstrap; review versions quarterly.

## 1. Targets
One shared TypeScript codebase:
- Web/PWA.
- Standalone self-contained `focus-voice-studio.html`.
- Windows Tauri 2 desktop with NSIS setup .exe (MSI optional).
- Android Capacitor 9 shell with Kotlin/Media3 native background playback.

Do not fork the audio algorithms or timer domain logic by platform.

## 2. Version baseline reviewed 2027-01-01
- React 19.3 (official docs latest major/minor line).
- TypeScript 7.1 (stable release announced Dec 17, 2026).
- Vite 8.4 supported patch line.
- Node.js 26 Active LTS.
- Capacitor 9 active; minimum Android API 26; minimum Android Studio 2026.1.4 per support policy.
- Tauri 2 stable documentation.

Verify exact patch compatibility at project bootstrap; do not use alpha/beta/RC/nightly packages in release builds.
References:
https://react.dev/versions
https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/
https://vite.dev/releases
https://github.com/nodejs/Release
https://capacitorjs.com/docs/main/reference/support-policy
https://capacitorjs.com/docs/android
https://v2.tauri.app/

## 3. Repository layout
```
apps/web/
apps/desktop/
apps/android/
packages/core/
packages/audio-engine/
packages/timer/
packages/storage/
packages/ui/
packages/schemas/
standalone/build-config/
tests/dsp/
tests/integration/
tests/e2e/
docs/research/
docs/architecture/
docs/alpha/
.github/workflows/
```
Use npm workspaces initially; avoid adding a monorepo orchestrator until justified.

## 4. Boundaries
- Audio engine: AudioContext lifecycle, noise generation, gain, crossfades, mixer, cleanup. No React imports.
- Timer: pure state machine (idle/running/paused/completed). Derive remaining time from deadline/monotonic clock; never rely on decrementing an interval counter.
- Voice: optional adapter around browser speech synthesis; handle asynchronous voice discovery, voiceschanged, cancellation. Off by default.
- Storage: versioned schema and migrations. IndexedDB for sessions; small preferences may use localStorage.
- UI: presentation and controls only; no DSP sample loops or timer truth in React render.

## 5. Audio implementation
Web: Web Audio API; start/resume after user gesture; AudioWorklet for hosted secure contexts where useful. Standalone file build must not depend on external worklet scripts; use precomputed AudioBuffer or compatible fallback when file:// restrictions apply. Ramp gains for all transitions. Avoid deprecated ScriptProcessorNode. Clean up nodes and close/suspend contexts correctly.
Refs: https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet and https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices

Android: Capacitor WebView for UI; native Kotlin Media3 MediaSessionService for background playback, media notification/controls, audio focus, and headphone disconnect. Typed JS/native bridge. Do not assume WebView audio survives screen lock or process reclamation.
Ref: https://developer.android.com/media3/session/background-playback

Windows: Tauri 2 with minimal capabilities, restrictive CSP, no broad filesystem/shell permissions by default. NSIS setup .exe is primary installer.
Ref: https://v2.tauri.app/distribute/windows-installer/

## 6. Standalone HTML
One file with inline CSS/JS; no CDN, remote fonts, runtime API, external worker, or external audio assets for core features. Must work offline when opened locally in supported desktop browsers. Browser speech is optional and OS/browser-dependent. Do not assume service workers operate from file://. Initial size target <=700 KiB, with documented exception for licensed assets. Test with network disabled.

## 7. PWA and native lifecycle
PWA caches hosted assets and provides offline fallback; browser background timers/audio are not guaranteed when the browser suspends or kills the process. Reconcile timer deadline on visibility/resume. Native Android playback must use native service.

## 8. Privacy
Local-first, no backend/accounts/analytics/microphone/location in Alpha. Persist only preferences and user-requested session history. Include reset/delete. No ambient recording. No network dependency for noise or timer.

## 9. Engineering standards
TypeScript strict mode; avoid any; runtime-validate external boundaries; dependency injection for clock/random/storage/platform; typed errors; small feature modules; no hidden mutable globals; deterministic lockfile; ESLint + formatter. DSP and timer functions should be independently testable. Record consequential choices as ADRs.

## 10. Tests
Unit: PSD/spectral properties, deterministic generators, timer transitions, schema validation, storage migrations.
Integration: audio graph creation/disposal, mixer transitions, lifecycle interruptions, native bridge.
E2E: start/stop, preset change, custom mix, timer pause/resume, refresh recovery, offline HTML.
Native: Android screen-lock/background, notification controls, audio focus, headset disconnect; Windows install/uninstall/launch.
Accessibility: keyboard-only, focus, contrast, screen-reader labels, reduced motion.
Soak: 60-minute playback, no unbounded memory/node growth or unexpected stop.

## 11. CI and release security
PR: npm ci; format/lint/typecheck; unit/integration; web + standalone build; browser E2E; native compile checks where runners permit.
Tag release: standalone HTML, Windows NSIS .exe, Android signed APK/AAB, SHA-256 sums, SBOM, artifact attestations where supported, release notes.
Use minimal per-job permissions; pin third-party actions to full commit SHAs; never expose signing secrets to PR jobs. Android keystore and passwords only in protected GitHub secrets; never commit them. Windows code signing recommended before broad distribution.
Refs: https://docs.github.com/en/actions/concepts/security/artifact-attestations and https://v2.tauri.app/distribute/pipelines/github/

## 12. Backend decision
No backend in Alpha. Consider Node LTS + Fastify + PostgreSQL only if cloud sync or hosted TTS becomes a concrete requirement. Never make backend necessary for local audio or timer.
