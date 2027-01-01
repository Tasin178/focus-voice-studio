# Release asset contract

Every published Focus Voice Studio release must contain exactly one of each application asset:

| Asset | Required filename | Build source |
| --- | --- | --- |
| Android package | focus-voice-studio.apk | Capacitor 9 Android build |
| Windows installer | focus-voice-studio.exe | Tauri 2 NSIS setup |
| Standalone app | focus-voice-studio.html | Vite single-file build |

A release is incomplete if any required asset is absent, empty, duplicated, or incorrectly named. The publishing workflow enforces the contract before creating a release. A separate SHA-256 manifest accompanies the three application assets. The standalone T_Engine Studio page is built and validated by CI as a separate developer tool; it does not replace or add to the three required Focus Voice release assets.

## Alpha signing and runtime limits

- The Android alpha workflow uses Gradle's debug build. The APK is installable and debug-signed, but it is not signed with a durable release keystore and is not suitable for Play Store publication. A protected Android signing keystore and secrets are required for production distribution and reliable in-place upgrades.
- The Windows NSIS setup is currently unsigned. Windows may show publisher or SmartScreen warnings. A trusted code-signing certificate and protected CI secrets are required for signed distribution.
- The initial Android target is a Capacitor WebView wrapper around the shared web app. Native Media3 background playback, media notification controls, audio focus handling, headset-disconnect handling, and screen-locked playback are not implemented or validated by this packaging scaffold. Do not promise reliable background playback yet.
- The standalone HTML remains a separate self-contained deliverable and is checked for remote script/style asset references before release publication.

## Workflow

- Pushes to the testing branch run CI for type checking, tests, the main app, the standalone Focus Voice HTML, and the standalone T_Engine Studio HTML.
- A tag matching v* builds the three Focus Voice release assets, validates the exact file set, computes checksums, and creates a GitHub Release.
- A manual workflow dispatch can publish an alpha from the testing branch using the selected release tag.
- Do not publish a release until the matching commit's three packaging jobs have succeeded and the resulting APK and installer have been manually tested.

## Local platform commands

- Windows: install Rust stable and the Windows build prerequisites, then run npm run build:windows.
- Android: install Android Studio and Android SDK, run npm run android:add once, then npm run android:sync after web changes. Build the debug APK from the android directory with ./gradlew assembleDebug.
- Focus Voice standalone: run npm run build:standalone and copy dist/index.html to focus-voice-studio.html.
- T_Engine Studio standalone: run npm run build:t-engine; the self-contained page is dist-t-engine/t-engine.html.
