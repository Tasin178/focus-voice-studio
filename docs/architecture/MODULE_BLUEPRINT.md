# Focus Voice Studio — Module Blueprint

Status: Alpha architecture rulebook. This document governs new code and refactors on the alpha branch.

## The LEGO rule

Build the product from small bricks. Each brick owns one responsibility, exposes a small public interface, and can be tested without rendering the whole app. A brick must not reach into another brick's private implementation.

Prefer composition over large classes, global state, and cross-feature imports.

## Dependency direction

```text
             Web / Desktop / Android shells
                         |
                  App composition
                         |
          +--------------+--------------+
          |              |              |
       UI layer      App services    Platform adapters
          |              |              |
          +-------- Public interfaces --+
                         |
       +-----------------+-----------------+
       |                 |                 |
   Audio domain      Timer domain      Preferences
       |                 |                 |
   DSP generators    Clock interface   Storage interface
       |
   Audio output adapter (Web Audio / native bridge)
```

Rules:
- UI may call application use-cases; it must not generate DSP samples or own timer truth.
- Domain modules must not import React, DOM APIs, Web Audio, Capacitor, or Tauri.
- Platform adapters implement interfaces defined by the domain/application layer; domain code never imports a platform adapter.
- The composition root is the only place that wires concrete implementations together.
- Cross-brick communication uses typed interfaces and events, not direct access to private fields.
- No circular dependencies.

## Bricks and responsibilities

| Brick | Owns | Must not own |
|---|---|---|
| Audio DSP | White/pink/brown sample algorithms, seeded randomness, spectral tests | AudioContext, UI, timer |
| Sound engine | Playback lifecycle, buffers, gain, fades, mixing, cleanup | React components, visual state |
| Timer | Idle/running/paused/completed state machine, deadline math | setInterval, UI, audio |
| Session service | Orchestrates focus sessions and completion events | Rendering, DSP internals |
| UI kit | Buttons, sliders, cards, meters, accessible primitives | Product rules or audio generation |
| Sound studio UI | Sound-layer controls and mixer presentation | Web Audio graph internals |
| Timer UI | Duration, start/pause/reset controls and display | Timer calculations |
| Preferences | Typed settings, validation, versioned persistence | Audio algorithms |
| Voice adapter (later) | Optional spoken cues and voice lifecycle | Default-on behavior or focus claims |
| Platform adapters | Browser audio, Android native playback, Windows shell | Duplicated domain logic |

## Target repository shape

Move toward this layout incrementally; do not perform a giant rewrite in one commit.

```text
src/
  app/
    composition/
    services/
  domain/
    audio/
      types.ts
      generators/
    timer/
      FocusTimer.ts
      types.ts
  engines/
    audio/
      AudioEngine.ts
      AudioOutput.ts
  features/
    sound-studio/
      components/
      hooks/
    focus-session/
      components/
      hooks/
  shared/
    ui/
    utilities/
  adapters/
    web-audio/
    storage/
    voice/
apps/
  desktop/
  android/
tests/
  unit/
  integration/
  dsp/
  e2e/
docs/
  architecture/
    decisions/
```

The current Alpha scaffold can retain its existing paths temporarily. New modules should follow these boundaries, and files should move only with tests and imports updated in the same small change.

## Public contracts (initial examples)

- `NoiseGenerator`: accepts validated generation options and returns samples. It has no browser dependencies.
- `AudioOutput`: start a generated layer, change its level, stop with a fade, stop all, dispose. It hides the concrete audio API.
- `Clock`: supplies monotonic time for timer calculations and is injectable in tests.
- `FocusTimer`: exposes typed state and commands; it never creates its own interval.
- `PreferencesStore`: load/save a versioned preferences object and report storage errors without crashing the app.

Keep contracts minimal. Add methods only when a real caller needs them.

## Brick acceptance checklist

Before a brick is considered complete:
1. It has one sentence describing its responsibility.
2. Its public API is typed and intentionally small.
3. It does not import another brick's private files.
4. It has unit tests for normal, boundary, and failure cases.
5. Side effects are behind injected interfaces where practical.
6. It cleans up resources it creates.
7. It has no hidden network, microphone, location, or analytics behavior.
8. Its README or module comment explains how to use it when the API is non-obvious.

## Build order

1. Stabilize the DSP generator and add spectral validation.
2. Extract an AudioOutput contract and keep Web Audio behind its adapter.
3. Keep the timer pure and inject its clock.
4. Split the UI into SoundStudio and FocusSession feature components.
5. Add preferences only after the settings schema is agreed.
6. Add Android and Windows adapters as separate bricks.
7. Add integration tests for the seams between bricks.

Each step should be a small PR/commit with tests. Avoid mixing a visual redesign, DSP rewrite, and platform integration in one change.

## Decision rule

When a feature request arrives, first identify which brick owns it. If it crosses boundaries, define or update the interface first, then implement each side separately. Preserve the existing public behavior unless a change is explicitly intended.
