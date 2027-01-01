# Branch and release workflow

Focus Voice Studio intentionally uses only two long-lived branches.

| Branch | Purpose | What belongs here |
|---|---|---|
| `main` | Stable product and official versions | Reviewed, tested code; tagged releases |
| `testing` | All alpha, beta, and release-candidate work | Experiments, fixes, validation, prerelease builds |

## Rules

1. Do not create feature, hotfix, release, or version-specific branches for routine work.
2. Work directly on `testing` in small, understandable commits.
3. Keep `main` stable. Promote a tested state from `testing` to `main` through one pull request.
4. Use Git tags such as `v0.2.0-alpha.1`, `v0.2.0-beta.1`, and `v1.0.0` for version snapshots. A tag is not another branch.
5. Alpha/prerelease builds are produced from `testing`; stable releases are tagged from `main`.
6. Every published release must contain exactly one Android APK, one Windows EXE installer, and one self-contained standalone HTML file, plus a SHA-256 manifest.
7. Do not publish a release if any required asset or validation gate is missing.

## Current migration

The original repository accumulated version-specific branches before this policy was adopted. New work uses only `main` and `testing`. Old branches are legacy references and should be removed after open pull requests and release tags no longer depend on them. Do not create replacement branches to clean them up.

## Development priorities

The immediate product goal is a reliable, low-friction focus sound environment:
- one clear first action;
- silence and core noise choices;
- comfortable, user-controlled playback;
- an optional timer that behaves correctly;
- offline-first operation and a standalone HTML build;
- robust audio lifecycle and platform behavior.

Focus Voice Studio's user-facing surface stays low-friction; the underlying T_Engine is intentionally broader. T_Engine should remain a powerful, reusable audio platform with its own standalone control app and an API suitable for unrelated projects. Keep advanced controls in the engine/studio surface rather than forcing every Focus Voice user to navigate them. Reliability, audio quality, interoperability, and measurable behavior matter more than feature count.
