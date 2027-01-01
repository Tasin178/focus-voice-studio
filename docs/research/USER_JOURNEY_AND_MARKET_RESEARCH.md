# User Journey and Market Research

**Review date:** 2027-01-01  
**Status:** Planning research; no product code changes  
**Release baseline:** `v0.1.0-alpha.1`

## Executive conclusion

Focus Voice Studio should become a **quiet, dependable, private sound environment that helps a person begin and repeat a work session with almost no setup**. The competitive opportunity is not to win by having the most sounds, the most adaptive signals, or the loudest claims. It is to be easier to trust, easier to start, more transparent about evidence, and reliably available across web, Android, Windows, and the standalone HTML build.

The product should help the user answer four questions:

1. What can I start right now?
2. Can I make it sound comfortable without fiddling?
3. Will it keep working while I study or work?
4. Can I return tomorrow and get the same comfortable setup quickly?

The one-year experience should feel like a familiar tool, not a demanding productivity coach.

## Research scope and limitations

This is a desk-research synthesis of peer-reviewed evidence, standards, platform documentation, competitor product descriptions, and a small sample of public user discussions. It is **not** a substitute for interviews, usability testing, or product analytics. Competitor claims are presented as their own positioning, not independently verified effectiveness claims. Public forum comments are anecdotal and cannot estimate how common a problem is.

No actual first-week, first-month, or first-year Focus Voice Studio usage cohort exists yet. The initial alpha is too new for retention analysis. We should not invent retention, engagement, conversion, or productivity results.

## The user I am designing for

Imagine I am a student, remote worker, reader, or creator who wants a more predictable auditory environment. I may be in a shared home, library, office, dormitory, or café. I do not want to explain a diagnosis, create an account, read a tutorial, or decide between fifty nearly identical sounds before I can begin.

My job-to-be-done is:

> When I sit down to do something that needs attention, help me quickly create a comfortable sound environment and settle into a session. Do not interrupt me, make unsupported promises, or make my routine dependent on an account or a network connection.

This persona is intentionally broad. The app must not infer ADHD, anxiety, tinnitus, sleep problems, or any other health condition from the sounds a person chooses.

## Journey: first use

### What I want

- Open the app and understand its purpose immediately.
- Start a sound—or choose silence—in a few seconds.
- Know what white, pink, and brown noise mean in plain language.
- Hear a gentle preview at a conservative level and control it myself.
- Optionally start a simple timer without being forced into a productivity method.
- Trust that the app is not recording me, requiring an account, or silently sending my session data anywhere.

### What should happen

1. **Land directly on the player.** Do not put a signup wall, survey, permission request, paywall, or multi-screen tutorial in front of the core experience.
2. **Offer a small first decision.** Show a few understandable choices: Silence, White, Pink, and clearly labelled experimental Brown. Put natural ambience and advanced mixing behind an optional “Explore sounds” path.
3. **Make the first audio action obvious.** A single user gesture starts/resumes audio. This is necessary for browser autoplay policies and is less surprising than auto-playing sound.
4. **Start conservatively.** Use a gentle fade-in, a sensible low initial gain, a visible master control, and no automatic volume escalation. Never imply that a percentage slider measures decibels.
5. **Keep the timer optional.** A short default suggestion can be offered, but the sound should work without a timer. Do not force Pomodoro or auto-start breaks.
6. **Explain limitations honestly.** Masking can make some external sounds less noticeable; it does not cancel or remove them and can mask alarms or other important cues.
7. **Offer one simple next step.** “Save this mix” or “Use this next time” is more useful than a tour of every capability.

### First-use success definition

A first-time user can start their chosen sound or select silence and understand the basic controls without help. A reasonable usability hypothesis is that most test participants should reach a comfortable first session in under one minute. This is a target to validate, not an existing measurement.

## Journey: first week

### What I want

- The app remembers the last comfortable setup.
- I can start again with one action rather than rebuilding a mix.
- The timer behaves correctly when I switch tabs, lock my phone, or return to the app.
- If I like a particular mix, I can save it and give it a useful name.
- I can tell whether I completed sessions without feeling judged by a streak counter.

### Product response

- Add recent setup and a small number of user-named favorites.
- Provide a few optional timer presets and a simple work/break cycle.
- Make pause, resume, stop, and “stop sound when timer ends” behavior predictable.
- Restore timer state from a deadline-based model after app suspension; do not assume background JavaScript timers are reliable.
- Add a small, local session history that users can clear or export.
- Keep notifications off until explicitly enabled. The app should not become another source of interruption.
- Build a stable routine cue such as “when I open my study desk, start my saved mix,” but do not use streak pressure or guilt-based reminders.

## Journey: first month

### What I want

- I have discovered which sounds I actually like, without being pushed into endless browsing.
- I can compare silence and a few sounds for my own work, rather than being told one sound is objectively best.
- I can see a useful picture of my own sessions: when I tend to work, which presets I return to, and whether I finish the sessions I start.
- I can export or delete my data.
- The app remains quiet, fast, and predictable.

### Product response

- Offer an optional personal comparison flow: try silence and a small number of sound conditions across several comparable sessions.
- Ask about perceived comfort and distraction separately. Do not label those responses as objective concentration, intelligence, productivity, or medical outcomes.
- Show descriptive trends locally; avoid scores that imply the app can measure focus.
- Provide import/export for presets and session history before considering accounts or cloud sync.
- Let users keep their current setup stable; discovery should never randomly change a saved mix.

Habit research suggests repeated behavior in a consistent context can become more automatic, but the time varies substantially. A 2024 systematic review of health-behavior studies found median estimates around 59–66 days in the studies that reported them, with wide individual variation and limitations in the evidence. This does **not** mean every Focus Voice Studio user needs 66 days or that app usage itself is beneficial. The design implication is simply to make a repeatable routine easy and forgiving; missing a day must not feel like failure.

## Journey: first year

### What I want

- The app is a dependable utility I can trust for daily work.
- My favorite mixes and settings are still mine after an update or device change.
- Audio does not unexpectedly stop, spike, click, or drain my battery.
- The app works offline when I need it.
- Updates are understandable, authenticated, and easy to decline when non-critical.
- My history is available to me, not harvested for advertising or sold as a behavioral profile.
- I can use it with a keyboard, screen reader, reduced motion, and the platform's normal media controls.

### Product response

- Prioritize audio continuity, lifecycle recovery, install/update integrity, and cross-platform QA over adding a large number of new sound categories.
- Make the Android background player a real native media service with notification controls and audio-focus handling.
- Offer portable local backups of presets and history.
- Consider encrypted sync only after repeated user demand and a clear threat model. The product must remain useful without a cloud account.
- Publish a transparent changelog and preserve user preferences through migrations.
- Keep the interface recognizable across versions; avoid redesigning the main player merely to create novelty.

## Market scan: what existing products teach us

| Product | Visible strengths / positioning | Product lesson for Focus Voice Studio |
|---|---|---|
| Noisli | Mixable sounds with individual volume controls, curated playlists, favorites, oscillation/shuffle, timer sessions, statistics, and a text editor. | Users value saved combinations and a timer connected to playback. Do not copy its entire feature surface; keep the first screen simpler. |
| myNoise | Fine-grained control over soundscape components, a very large catalog, mobile/offline options, and a no-ad / no-subscription positioning for its app catalog. Its Android FAQ explicitly notes that a large catalog can make choosing a soundscape complicated and that responses vary by person. | Advanced controls are valuable after discovery, but too many choices create a search problem. Start with a few useful presets and a clear route to advanced mixing. |
| Endel | Adaptive soundscapes and a broad focus/relax/sleep/activity positioning; its site describes using inputs such as time, weather, heart rate, and location. | Adaptation is compelling, but it raises complexity and privacy questions. Do not collect location or biometrics just to choose background sound. |
| Brain.fm | Task-oriented categories, a large audio catalog, and count-up, countdown, and interval timers. | Clear work modes and session tools are understandable value. Avoid unsupported neuroscience superiority claims and avoid building an endless library before core reliability is proven. |

### Qualitative user signals

Public user discussions about focus-audio apps include complaints about repetitive tracks, sound changes that become too loud or noticeable, interfaces that become cryptic as options accumulate, and repeated upgrade prompts that interrupt the very activity the app is supposed to support. Other people report that familiar, repetitive sounds can become a useful cue for starting work.

These are qualitative signals from self-selected forum participants, not representative surveys. They point to product hypotheses to test:

- Familiarity can be a feature; do not rotate a saved sound unexpectedly.
- Optional variation should be gentle, visible, and off by default.
- Put advanced choices behind progressive disclosure.
- Never interrupt a running focus session with upgrade prompts or promotional notifications.

## Evidence review and product implications

### Background noise and task performance

A 2024 systematic review and meta-analysis included 13 studies (N=335) in youth with ADHD or elevated attention symptoms and found a small positive effect for white/pink noise on laboratory task performance (Hedges' g=0.249; 95% CI 0.135–0.363). In non-ADHD comparison groups (11 studies, N=335), the pooled effect was small and negative (g=-0.212; 95% CI -0.355 to -0.069). No eligible brown-noise studies were identified.

**Implication:** white and pink noise may be worth offering as optional masking tools; do not claim they improve everyone's focus. Brown noise remains a preference/experimental option, not a proven superior option. Never ask users to disclose a diagnosis.

### Natural sounds

A 2026 simulated open-plan office study (N=36) examined filtered natural sounds and reported some improvements in soundscape pleasantness and self-reported workload measures. This is a small, context-specific study, not proof of better learning or long-term productivity.

**Implication:** natural ambience can be explored as preference-based masking, but should not displace silence or be marketed as a cognitive enhancer.

### Habit and behavior design

The Stanford Behavior Design Lab summarizes the Fogg Behavior Model as motivation, ability, and a prompt converging at the same moment. Habit research emphasizes repetition in a consistent context, while also documenting large individual differences and limits to how easily habits form.

**Implication:** make starting extremely easy, allow users to link a session to a routine they choose, and avoid guilt, streaks, or aggressive notifications. A missed session is not a failure.

### Hearing safety

WHO safe-listening guidance emphasizes that risk depends on both listening level and duration. It gives 80 dB for up to 40 hours per week as an example exposure reference and recommends keeping volume down. A software slider cannot know ear-level sound pressure without calibrated hardware.

**Implication:** conservative default gain, smooth transitions, no sudden alerts, no automatic loudness increases, and no claims that the app's gain control is a hearing-protection limiter.

### Technical platform expectations

- Web Audio contexts should be started or resumed from a user gesture; background and lifecycle behavior needs deliberate handling.
- AudioWorklet provides a separate audio-processing thread for custom low-latency DSP in supported secure contexts; it should be introduced only when profiling or DSP needs justify it.
- Android background playback should use a foreground media service / MediaSessionService rather than relying on a WebView page remaining alive.
- Tauri updates require signed artifacts and verification with a public key; the private signing key must remain secret.
- WCAG 2.2 includes keyboard access and target-size expectations; accessibility needs to be part of the design, not an end-of-project patch.

## What data exists today—and what does not

The GitHub release API snapshot for `v0.1.0-alpha.1` showed 4 downloads for the Windows installer, 2 for the standalone HTML, and 0 for the APK at the time of this review. These are asset-download counters, not unique people, successful installations, active users, or completed sessions. The release is brand new, so this data must not be used to infer market demand or retention.

There is currently no basis for calculating day-1, day-7, day-30, or year-one retention. The next step is not to add invasive analytics; it is to make the app useful locally and define a privacy-respecting measurement plan.

## Measurement plan: questions before dashboards

Measure product quality, not just time spent listening.

| Question | Useful measure | Guardrail |
|---|---|---|
| Can a new user begin quickly? | Time from app-ready to first successful playback / silence selection; completion in moderated usability tests. | No forced account, tutorial, or permission sequence. |
| Does audio stay dependable? | Unexpected stops, clipping, pops, recovery time, memory growth, battery impact, and 60-minute soak results. | Do not equate long listening time with success. |
| Does the user find a repeatable setup? | Local favorite creation, recent-mix reuse, and optional self-report that the setup was comfortable. | Do not infer diagnosis or objective focus. |
| Does the timer help rather than interrupt? | Timer completion, pause/resume accuracy, and user-selected sound-stop behavior. | No loud alarm by default; no mandatory Pomodoro. |
| Does the product earn repeat use? | Optional local day/week/month summaries; voluntary feedback; opt-in research interviews. | No background tracking, microphone capture, location, or default telemetry. |
| Can users trust updates? | Signature validation, checksum verification, successful update / rollback tests, and clear update notes. | Never silently install untrusted binaries. |

### Recommended event model

For the foreseeable future, keep events local to the device. If a user chooses to export a diagnostics or research report, show exactly what it contains before export. Do not collect audio, microphone data, task content, browsing history, precise location, biometrics, or health status. Any future anonymous telemetry must be opt-in, documented, minimal, and separately revocable.

## Product decisions from this research

1. **Keep the first screen small.** Silence + three core noise choices are enough to begin.
2. **Make the engine boringly reliable.** Audio continuity, lifecycle recovery, fades, cleanup, and spectral validation are more important than a bigger preset catalog.
3. **Save a user's choices.** Favorites, recent mixes, and optional local history give the first week a reason to return.
4. **Make personalization user-directed.** Start with simple comparisons and saved settings; do not require personal signals or opaque adaptive logic.
5. **Treat privacy as a feature.** Local-first and offline operation should remain true in every app version.
6. **Respect attention.** No ads, upgrade prompts, streak guilt, unnecessary notifications, or unpredictable sound changes during a session.
7. **Keep every platform honest.** A feature is not “supported” until it works in the browser, standalone HTML, Windows app, and Android app—or is clearly marked platform-specific.

## Sources

- Nigg et al., 2024, systematic review/meta-analysis of white/pink noise and attention: https://pubmed.ncbi.nlm.nih.gov/38428577/
- 2026 simulated office natural-sound study: https://www.sciencedirect.com/science/article/pii/S0003682X26000472
- Gardner, 2024, review on habit theory and real-world behavior: https://doi.org/10.1111/spc3.12975
- 2024 systematic review/meta-analysis on habit formation: https://pmc.ncbi.nlm.nih.gov/articles/PMC11641623/
- Stanford Behavior Design Lab, Fogg Behavior Model: https://behaviordesign.stanford.edu/resources/fogg-behavior-model
- Noisli features: https://www.noisli.com/features
- Noisli plan comparison: https://support.noisli.com/what-are-the-differences-between-the-free-pro-and-the-business-plan/
- myNoise Android FAQ (updated 2026-09-05): https://mynoise.net/Android/EN/FAQ.php
- myNoise product / offline positioning: https://mynoise.net/
- Endel product positioning: https://endel.io/
- Brain.fm product positioning: https://www.brain.fm/
- WHO safe listening: https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening
- MDN Web Audio best practices: https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices
- MDN AudioWorklet: https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet
- Android Media3 background playback: https://developer.android.com/media/media3/session/background-playback
- Tauri updater and signing: https://tauri.app/plugin/updater/
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
