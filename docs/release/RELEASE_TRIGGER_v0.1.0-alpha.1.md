# Release build trigger

This branch is the release candidate for **Focus Voice Studio v0.1.0-alpha.1**.

The GitHub Actions release workflow must build and attach:
- `focus-voice-studio.apk`
- `focus-voice-studio.exe`
- `focus-voice-studio.html`

It must not publish the prerelease unless all three platform builds and the release asset verification step pass.

This marker file exists only to trigger the release-branch workflow; the application source is inherited from `alpha/0.1.0`.
