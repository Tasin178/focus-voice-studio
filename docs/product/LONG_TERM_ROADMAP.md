# Focus Voice Studio — Long-Term Product Roadmap

**Planning date:** 2027-01-01  
**Planning horizon:** Alpha through the first year after launch, with a 2-year outlook  
**Current baseline:** `v0.1.0-alpha.1`  
**Status:** Goals and sequencing only. This document does not authorize implementation by itself.

## North star

Build the most dependable, understandable, and privacy-respecting way to create a comfortable background sound environment for focused work.

The product succeeds when a person can start a familiar setup quickly, trust it to keep working, and return to it without friction. It does not need to maximize screen time, listening hours, subscriptions, or the number of sounds in the catalog.

### Product promise

- **Fast to start:** sound or silence, then work.
- **Comfortable by design:** conservative gain, smooth transitions, no sudden alerts.
- **Dependable:** audio, timer, and saved settings behave predictably across lifecycle changes.
- **Private and local-first:** the core experience works without accounts, cloud services, or telemetry.
- **Portable:** web, offline standalone HTML, Windows, and Android remain first-class.
- **Honest:** clear distinctions between evidence, user preference, and unproven ideas.

## Product principles

1. **The LEGO-house architecture stays.** Every capability is a small module with a clear contract: audio engine, timer, persistence, UI, platform adapters, update service, and export/diagnostics. Modules should be independently testable and loosely coupled.
2. **Core functionality never depends on the network.** Noise generation, saved presets, timer, and standalone HTML must remain usable offline.
3. **Silence is a real choice.** Do not assume more sound is always better.
4. **No medical positioning.** Do not diagnose, treat, or imply guaranteed cognitive enhancement.
5. **User agency over automation.** Defaults should be safe and predictable; advanced behavior is explicit and reversible.
6. **No attention traps.** No ads, streak guilt, unnecessary notifications, upgrade popups, or random sound changes during a session.
7. **Privacy before convenience.** Do not add accounts or cloud sync until user demand, threat model, and data ownership are clear.
8. **Release completeness is strict.** Every release must contain one APK, one Windows EXE, and one standalone self-contained HTML file. A missing asset means the release is incomplete.

## Experience goals by time horizon

| Horizon | The user should feel | Product capability required |
|---|---|---|
| First use | “I understand this, and I can start in seconds.” | Direct player landing, a few core choices, one obvious play action, optional timer, conservative volume. |
| First week | “It remembers my setup and does not get in my way.” | Recent setup, favorites, reliable timer, stable playback through normal device interruptions, local history. |
| First month | “I know what I like and can make a repeatable routine.” | Simple custom mixes, optional personal comparison, local trends, import/export, understandable controls. |
| First year | “I trust this tool and my settings/data are still mine.” | Robust native playback, signed updates, platform parity, migrations, backup/export, strong QA and accessibility. |
| Year two | “It improves without becoming bloated or invasive.” | Carefully validated sound additions, optional encrypted sync only if justified, long-term maintenance and compatibility. |

## Roadmap stages and gates

Stages are ordered by dependency, not promised calendar dates. Release numbers below are planning labels and may change after technical validation.

### Stage 1 — Alpha hardening (target: 0.2.x)

**Goal:** make the existing product dependable before expanding its catalog.

Priority work:
- Complete DSP validation for white, pink, and brown generators using documented PSD slopes and tolerances.
- Test RMS/peak levels, DC offset, clipping, finite samples, discontinuities, fades, deterministic seeded output, and long-duration behavior.
- Harden the sound engine against suspend/resume, device changes, context interruption, repeated start/stop, and disposal races.
- Run 60-minute audio soak tests and check memory/node growth, unexpected stops, clicks, and CPU/battery impact.
- Validate timer behavior after refresh, tab suspension, device sleep, and process restoration using deadline-based state.
- Add browser/device test matrix and manual smoke tests for the standalone HTML with network disabled.
- Review accessibility: keyboard-only use, focus visibility, labels, contrast, screen-reader announcements, reduced motion, and touch target size.
- Keep the first-launch path simple; confirm no account, network, or permissions are needed for core playback.

**Exit gate:**
- No known critical audio corruption or timer correctness defects.
- Reproducible spectral test results are documented.
- Offline HTML passes a network-disabled smoke test.
- A small moderated usability test shows that first-time users can start a sound or choose silence without coaching.
- Unsupported platform features are labelled honestly.

### Stage 2 — Daily-use reliability (target: 0.3.x–0.5.x)

**Goal:** make the first week genuinely better than the first session.

Priority work:
- Add recent setup and user-named favorite mixes, stored locally.
- Add a small number of optional timer presets and work/break cycles. Keep free-form timer use equally easy.
- Add local session history with clear, descriptive summaries; provide delete and export.
- Implement Android background playback with a native Media3 `MediaSessionService`, media notification controls, audio focus, noisy-output/headset-disconnect handling, and correct lifecycle cleanup.
- Test Windows sleep/resume, device switching, install/uninstall, and app restart.
- Handle mobile audio interruptions and Bluetooth route changes without unexpected gain jumps.
- Make preferences and favorites survive normal upgrades through versioned schema migrations.
- Allow users to export/import preferences and favorite mixes without signing in.
- Keep update checks explicit, show release notes, verify signatures/integrity, and make the update path platform-specific and understandable.

**Exit gate:**
- A user can close and reopen the app and restore their preferred setup.
- Android playback behavior is validated on real devices, including screen-off and audio-focus changes.
- Local history is deletable and portable.
- Update integrity and recovery tests pass for each supported native platform.

### Stage 3 — Personal fit and useful insight (target: 0.6.x–0.9.x)

**Goal:** help users learn their preferences without claiming to measure their brain or productivity.

Priority work:
- Add optional personal comparisons between silence and a few sound conditions.
- Use repeated sessions and, where practical, counterbalanced order; explain that task, environment, fatigue, and expectation affect results.
- Ask about comfort, perceived distraction, and preference as separate questions.
- Build local-only summaries: sessions started/completed, favorite presets, and time-of-day patterns.
- Make all summaries descriptive, not grades or productivity scores.
- Provide transparent CSV/JSON export and delete controls.
- Improve presets and mix editing progressively: basic presets first, independent layer volumes and advanced controls only when requested.
- Add natural ambience only where licensing, offline delivery, sonic quality, and user testing justify the maintenance cost.
- Consider a simple session note only if usability testing shows a genuine need; never collect document or task content.

**Exit gate:**
- Users understand that personal comparisons are exploratory and not medical or objective focus tests.
- No personal session data leaves the device by default.
- New sound choices do not make the main screen harder to use.
- Added sounds pass loudness consistency, loop seam, artifact, and long-play tests.

### Stage 4 — Trustworthy 1.0

**Goal:** ship a product that can be recommended as a reliable everyday utility.

Required quality:
- Complete browser, standalone HTML, Windows, and Android acceptance matrices.
- Signed Android release artifacts and a stable app-signing key custody process.
- Windows Authenticode signing before broad public distribution, subject to cost and certificate availability.
- Authenticated native update flows. Tauri updates must validate signatures; Android update behavior must follow the actual distribution channel (for example, Google Play in-app updates only when distributed through Play).
- Keep a clear manual download path for users who choose standalone HTML or direct APK distribution.
- Verify SHA-256 checksums, produce release notes, retain build provenance/SBOM where available, and document rollback/recovery.
- Complete keyboard and screen-reader testing and a WCAG 2.2 AA-oriented audit.
- Publish privacy, limitations, and evidence pages that match actual product behavior.
- Support one-click reset and portable backup/export.

**Release gate:**
- All three mandatory assets exist: exactly one project APK, one Windows EXE installer, and one standalone self-contained HTML build.
- Release artifacts are tested, named consistently, and have checksums.
- No known critical or high-severity security, audio, data-loss, or accessibility defect remains unresolved without an explicit release decision.
- Installer signing state and Android distribution/signing state are accurately disclosed.
- Release notes state what is new, what changed, and any known limitations.

### Stage 5 — First-year stewardship (1.0.x through year one)

**Goal:** earn trust through maintenance rather than feature volume.

Priority work:
- Maintain OS/browser compatibility and dependency patch cadence.
- Re-run DSP, lifecycle, soak, performance, and offline tests before meaningful releases.
- Improve onboarding only from observed usability friction.
- Maintain saved data compatibility and provide safe migrations.
- Audit signing keys, update endpoints, permissions, dependencies, and supply-chain workflows.
- Publish a short evidence review before major feature claims or new sound families.
- Collect voluntary feedback in-product without interrupting playback.
- Review support requests and user feedback quarterly; publish the top product changes and reasons.
- Keep release assets reproducible and the 3-artifact release contract intact.

**First-year success should be judged by:**
- Users can keep a familiar setup and trust it to work.
- Measured audio/timer reliability improves release over release.
- Users can take their presets and history with them.
- No privacy surprise, account lock-in, or forced update behavior is introduced.
- The product remains understandable to a first-time user despite gaining depth.

### Stage 6 — Year-two options (only after evidence of demand)

Potential directions, not commitments:
- Optional encrypted multi-device sync for presets and user-selected history.
- A small, curated ambience library with clear sourcing/licensing and offline support.
- More advanced generator controls and user-authored mix profiles.
- Scheduled session shortcuts or OS-level launch integrations.
- Additional desktop/mobile platforms only if support and QA capacity exist.

Do not pursue social feeds, leaderboards, health/biometric inference, automatic location-based sound selection, subscription gating of basic noise/timer functionality, or AI sound recommendations merely because competitors offer them.

## The LEGO-house module map

Keep the domain core platform-neutral. Each brick owns one responsibility and exposes a narrow typed interface.

| Brick | Owns | Must not own |
|---|---|---|
| Audio engine | Generation, mixer graph, gain ramps, lifecycle, output state | React components, persistence, update checks |
| DSP generators | Deterministic sample generation and spectral characteristics | UI state, platform permission flows |
| Timer core | Pure timer/session state machine and deadline calculations | Audio graph or page interval as source of truth |
| Session history | Local session records, retention policy, export/delete | Network analytics |
| Preferences/presets | Versioned schema, saved mixes, migrations | Rendering/UI layout |
| Platform adapters | Browser Web Audio, Android native service bridge, Windows/native lifecycle | Product rules duplicated per platform |
| UI shell | Controls, feedback, accessible presentation | DSP loops or business-rule truth |
| Update service | Release discovery, signature/integrity checks, platform update handoff | Sound engine or user data |
| Release pipeline | Repeatable builds for the three required deliverables, checksums, provenance | Application runtime behavior |

Use dependency injection for clock, random source, output adapter, storage, and platform capabilities. Each module should have unit tests independent of the UI.

## Success metrics: proposed hypotheses, not current results

### First-use metrics
- Median time from app-ready to first successful playback or silence selection.
- Percentage of first-time usability-test participants who can start a comfortable session without coaching.
- Percentage who understand how to stop audio and adjust master gain.
- First-use completion rate for the optional timer path.

### First-week metrics
- Return on more than one day, measured only in voluntary research or local summaries.
- Favorite/recent mix reuse.
- Timer pause/resume and completion correctness.
- Reports of unexpected playback stops or preference loss.

### First-month metrics
- Preset reuse versus catalog browsing.
- Voluntary comfort/distraction feedback.
- Local history export/delete success.
- Qualitative reports of whether the app feels simpler or more distracting over time.

### First-year metrics
- Crash-free sessions and audio interruption recovery.
- Audio soak and resource stability across release versions.
- Successful update and rollback rates.
- Accessibility defects resolved.
- User-reported trust, portability, and ease of use.
- Support burden and regression rate by platform.

### Guardrails

- Do not optimize for minutes listened, notifications opened, streak length, or daily active use as standalone goals.
- Do not infer productivity from background audio duration.
- Do not collect microphone samples, ambient audio, task content, precise location, biometrics, or health diagnoses.
- Do not enable analytics by default. Local statistics are the default; any future telemetry requires a separate, informed opt-in.
- Do not compare users or create leaderboards.

## Research and validation plan

Before designing a major feature:
1. Interview a small, varied group of intended users (students, remote workers, shared-space users, and people who prefer silence). Do not screen for medical diagnoses.
2. Observe first-use tasks: begin audio, choose silence, adjust volume, start/stop timer, save a mix, and find update/privacy information.
3. Ask what felt confusing, surprising, or interruptive—not only what features they want.
4. Test returning-user tasks after several days: restore a setup, edit a favorite, resume after interruption, and export data.
5. Repeat tests after meaningful UI changes; publish findings and limitations in the repository.
6. Review scientific evidence before any efficacy claim or new “focus mode” claim.

## Major risks and mitigations

| Risk | Mitigation |
|---|---|
| Sound that users find fatiguing or too loud | Conservative defaults, smooth fades, level consistency, listening guidance, and user control. |
| Audio stops when Android screen locks | Native Media3 foreground media service and real-device validation. |
| Audio engine becomes a monolith | Maintain adapter boundary and separate DSP, orchestration, and UI. |
| Too many choices overwhelm new users | Progressive disclosure, a small default palette, favorites, and search only when catalog size warrants it. |
| Focus claims exceed evidence | Claims review, source tracking, and preference-first language. |
| User history becomes sensitive or risky | Local storage, data minimization, clear retention, export/delete, no default cloud. |
| Updates compromise user trust | Signed artifacts, signature verification, transparent notes, checksums, rollback and protected key custody. |
| Cross-platform feature parity creates false promises | Capability matrix and explicit platform-specific labels. |
| Release becomes difficult to reproduce | Locked dependencies, CI build validation, checksums, SBOM/provenance, documented release checklist. |

## Deferred decisions

Do not decide these by intuition alone:
- Whether a cloud account or sync is needed.
- Whether to add more soundscapes, recorded ambience, or generated textures.
- Whether advanced equalization should be a standard control or an expert panel.
- Whether to add scheduled reminders.
- Whether to include a text editor, task list, or notes.
- Whether to introduce paid tiers or subscriptions.

Each decision needs repeated user demand, a maintenance estimate, evidence of user benefit, accessibility/privacy review, and a clear statement of what remains free and offline.

## Review cadence

- Revisit this roadmap after each meaningful release and at least quarterly.
- Re-check scientific, platform, security, and accessibility references before major changes.
- Replace hypotheses with observed results only when evidence exists; preserve the distinction between usability-test findings, user anecdotes, product telemetry, and published research.

## Related documents

- [User Journey and Market Research](../research/USER_JOURNEY_AND_MARKET_RESEARCH.md)
- [Scientific Evidence and Sound Safety](../research/SCIENTIFIC_EVIDENCE.md)
- [Architecture and Engineering Plan](../architecture/ARCHITECTURE.md)
- [Module Blueprint](../architecture/MODULE_BLUEPRINT.md)
- [Sound Engine Architecture](../architecture/SOUND_ENGINE.md)
- [Update Service Architecture](../architecture/UPDATE_SERVICE.md)
- [Release Asset Contract](../release/RELEASE_CONTRACT.md)
