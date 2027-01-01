# T_Engine spectral tilt

## Purpose

Spectral tilt is a broad tonal-balance control. Positive values make the upper spectrum more prominent relative to the low end; negative values do the reverse. It is a sound-design control, not a validated attention or health intervention.

## Control contract

- API: `T_Engine.setSpectralTilt(dbPerOctave, rampSeconds?)`.
- Nominal range: `-6..+6 dB/octave`; positive brightens, negative darkens.
- Default transition: 120 ms, using Web Audio AudioParam ramps to avoid abrupt parameter jumps.
- Nominal pivot: 1 kHz.
- Broad shaping region: low shelf at 250 Hz and high shelf at 4 kHz.
- At the maximum setting, each shelf is driven to approximately 12 dB in opposite directions, corresponding to two octaves from the nominal pivot to each shelf frequency.

## Important response qualification

The control is implemented as a pair of broad Web Audio shelving filters. The dB/octave label is a nominal slope target, not a promise of a mathematically straight-line response at every frequency. Shelf transition curves overlap and the final response also includes the independent low/mid/high EQ controls. The exact response depends on the browser's conforming biquad implementation and the EQ settings.

The underlying biquad filter model and shelving filter behavior follow the Web Audio specification. This is intentionally a real filter graph rather than relabeling three static presets as a continuous control.

## Validation still required

Before treating this as a calibrated DSP feature, add automated frequency-response measurements across supported sample rates and browsers. In particular, verify the realized response at octave-spaced points, document tolerances, and test combined tilt plus EQ. The current unit tests validate API forwarding, clamping, and parameter validation; they do not establish acoustic response accuracy.

## Listening guidance

Use conservative playback levels. Digital gain and filter settings do not measure sound pressure level at the ear; actual exposure depends on the playback device, headphones/speakers, fit, level, and duration. Do not interpret a particular tilt or frequency as a scientifically established focus setting.
