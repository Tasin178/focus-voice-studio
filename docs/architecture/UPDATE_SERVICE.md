# GitHub update checks

The update checker is a separate feature brick. It reads public GitHub Releases metadata for this repository and never downloads or executes an update itself.

## User flow

1. The user clicks **Check for updates**.
2. The checker requests the latest public release list from the GitHub Releases API.
3. Stable releases are considered by default. The user can enable **Include alphas & prereleases** to include alpha/beta/RC releases too.
4. Semantic versions are compared, including prerelease identifiers such as `alpha.2` and `alpha.10`.
5. If a newer eligible release exists, the UI asks whether the user wants it and offers the official GitHub release page. Nothing is installed or downloaded automatically.

## Trust boundaries

- Release metadata must be a non-draft release with a valid semantic-version tag.
- Release links are accepted only from this repository's official GitHub Releases URL.
- Network, HTTP, and malformed-response errors are surfaced without crashing the app.
- The app does not execute downloaded files or trust release notes as code.

## Platform updater roadmap

A release-page handoff is the first safe cross-platform implementation. Seamless installation requires a separate signed updater path:
- Tauri updater plugin with a public verification key embedded in the app and signed update artifacts in CI.
- Android update distribution via a trusted store or an explicit APK download/install flow; Android cannot silently replace the installed app.
- Standalone HTML can only point to the release/download page; it cannot replace itself reliably in every browser or file context.

Never add an unsigned auto-execution path. Signing keys remain CI secrets and the app embeds only public verification material.
