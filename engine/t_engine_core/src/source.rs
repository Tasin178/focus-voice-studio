//! Deterministic, bounded procedural source rendering.

use std::f32::consts::TAU;

pub const DEFAULT_SAMPLE_RATE: u32 = 48_000;
const MIN_SAMPLE_RATE: u32 = 8_000;
const MAX_SAMPLE_RATE: u32 = 192_000;
const MAX_DURATION_SECONDS: f32 = 120.0;
const MAX_FREQUENCIES: usize = 32;
const MAX_SAMPLES: usize = 8_000_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NoiseColor {
    White,
    Pink,
    Brown,
    Blue,
    Violet,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Waveform {
    Sine,
    Triangle,
    Square,
    Sawtooth,
}

#[derive(Clone, Debug, PartialEq)]
pub enum SourceSpec {
    Noise { color: NoiseColor, seed: u64 },
    LowPassNoise { cutoff_hz: f32, seed: u64 },
    Oscillator { frequency_hz: f32, waveform: Waveform, phase_radians: f32 },
    MultiTone { frequencies_hz: Vec<f32>, waveform: Waveform },
    /// A stack of consecutive integer partials above a fundamental frequency.
    HarmonicStack { fundamental_hz: f32, partials: usize, waveform: Waveform },
    FrequencySweep { start_hz: f32, end_hz: f32 },
    AmplitudeModulated { carrier_hz: f32, modulation_hz: f32, depth: f32 },
    PulseTrain { frequency_hz: f32, pulse_width: f32 },
    SampleHold { update_rate_hz: f32, seed: u64 },
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct EngineConfig {
    pub sample_rate: u32,
    pub duration_seconds: f32,
    pub amplitude: f32,
}

impl Default for EngineConfig {
    fn default() -> Self {
        Self { sample_rate: DEFAULT_SAMPLE_RATE, duration_seconds: 10.0, amplitude: 0.18 }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct RenderedSource {
    pub sample_rate: u32,
    pub samples: Vec<f32>,
}

impl RenderedSource {
    pub fn duration_seconds(&self) -> f64 {
        self.samples.len() as f64 / f64::from(self.sample_rate)
    }
}

fn validate_config(config: EngineConfig) -> Result<usize, &'static str> {
    if !(MIN_SAMPLE_RATE..=MAX_SAMPLE_RATE).contains(&config.sample_rate) {
        return Err("sample_rate must be between 8000 and 192000 Hz");
    }
    if !config.duration_seconds.is_finite()
        || config.duration_seconds <= 0.0
        || config.duration_seconds > MAX_DURATION_SECONDS
    {
        return Err("duration_seconds must be finite and in (0, 120]");
    }
    if !config.amplitude.is_finite() || !(0.0..=1.0).contains(&config.amplitude) {
        return Err("amplitude must be finite and in [0, 1]");
    }
    let count = (config.sample_rate as f64 * f64::from(config.duration_seconds)).floor() as usize;
    if count == 0 || count > MAX_SAMPLES {
        return Err("render exceeds the configured sample memory budget");
    }
    Ok(count)
}

fn validate_frequency(value: f32, sample_rate: u32) -> Result<(), &'static str> {
    if !value.is_finite() || value <= 0.0 || value >= sample_rate as f32 / 2.0 {
        return Err("frequency must be finite, above zero, and below Nyquist");
    }
    Ok(())
}

fn random_unit(state: &mut u64) -> f32 {
    // Mulberry32, kept bit-for-bit compatible with the TypeScript sourceRandom()
    // and src/audio/noise.ts seededRandom() implementations.
    let mut value = (*state as u32).wrapping_add(0x6D2B_79F5);
    *state = u64::from(value);
    value = (value ^ (value >> 15)).wrapping_mul(value | 1);
    value ^= value.wrapping_add((value ^ (value >> 7)).wrapping_mul(value | 61));
    (value ^ (value >> 14)) as f32 / 4_294_967_296.0
}

fn waveform(phase: f32, shape: Waveform, sample_rate: u32, fundamental_hz: f32) -> f32 {
    if shape == Waveform::Sine {
        return phase.sin();
    }
    let max_harmonic = ((sample_rate as f32 * 0.49 / fundamental_hz).floor() as usize).clamp(1, 128);
    let mut sum = 0.0;
    let mut normalization = 0.0;
    match shape {
        Waveform::Sine => unreachable!(),
        Waveform::Triangle => {
            let mut sign = 1.0;
            for harmonic in (1..=max_harmonic).step_by(2) {
                let weight = 1.0 / (harmonic * harmonic) as f32;
                sum += sign * weight * (phase * harmonic as f32).sin();
                normalization += weight;
                sign = -sign;
            }
        }
        Waveform::Square => {
            for harmonic in (1..=max_harmonic).step_by(2) {
                let weight = 1.0 / harmonic as f32;
                sum += weight * (phase * harmonic as f32).sin();
                normalization += weight;
            }
        }
        Waveform::Sawtooth => {
            for harmonic in 1..=max_harmonic {
                let weight = if harmonic % 2 == 0 { -1.0 } else { 1.0 } / harmonic as f32;
                sum += weight * (phase * harmonic as f32).sin();
                normalization += weight.abs();
            }
        }
    }
    if normalization > 0.0 { sum / normalization } else { 0.0 }
}

/// Render one procedural source into bounded mono floating-point PCM.
/// Output is deterministic for the same specification, configuration, and seed.
pub fn render_source(spec: &SourceSpec, config: EngineConfig) -> Result<RenderedSource, &'static str> {
    let count = validate_config(config)?;
    let rate = config.sample_rate;
    let amplitude = config.amplitude;
    let mut samples = vec![0.0_f32; count];

    match spec {
        SourceSpec::Noise { color, seed } => {
            let mut state = *seed;
            let mut brown = 0.0_f32;
            let mut pink_state = [0.0_f32; 3];
            let mut previous = 0.0_f32;
            let mut previous_difference = 0.0_f32;
            for sample in &mut samples {
                let white = random_unit(&mut state) * 2.0 - 1.0;
                let value = match color {
                    NoiseColor::White => white,
                    NoiseColor::Pink => {
                        pink_state[0] = 0.99765 * pink_state[0] + white * 0.0990460;
                        pink_state[1] = 0.96300 * pink_state[1] + white * 0.2965164;
                        pink_state[2] = 0.57000 * pink_state[2] + white * 1.0526913;
                        (pink_state[0] + pink_state[1] + pink_state[2] + white * 0.1848) * 0.12
                    }
                    NoiseColor::Brown => {
                        brown = (brown + white * 0.02).clamp(-1.0, 1.0);
                        brown
                    }
                    NoiseColor::Blue => white - previous,
                    NoiseColor::Violet => {
                        let difference = white - previous;
                        let output = difference - previous_difference;
                        previous_difference = difference;
                        output
                    }
                };
                *sample = value * amplitude;
                previous = white;
            }
        }
        SourceSpec::LowPassNoise { cutoff_hz, seed } => {
            validate_frequency(*cutoff_hz, rate)?;
            let alpha = 1.0 - (-TAU * cutoff_hz.min(rate as f32 * 0.45) / rate as f32).exp();
            let mut state = *seed;
            let mut filter_state = 0.0_f32;
            for sample in &mut samples {
                filter_state += alpha * (random_unit(&mut state) * 2.0 - 1.0 - filter_state);
                *sample = filter_state * amplitude;
            }
        }
        SourceSpec::Oscillator { frequency_hz, waveform: shape, phase_radians } => {
            validate_frequency(*frequency_hz, rate)?;
            if !phase_radians.is_finite() { return Err("phase must be finite"); }
            for (index, sample) in samples.iter_mut().enumerate() {
                let phase = phase_radians + TAU * frequency_hz * index as f32 / rate as f32;
                *sample = waveform(phase, *shape, rate, *frequency_hz) * amplitude;
            }
        }
        SourceSpec::MultiTone { frequencies_hz, waveform: shape } => {
            if frequencies_hz.is_empty() || frequencies_hz.len() > MAX_FREQUENCIES {
                return Err("multi-tone requires between 1 and 32 frequencies");
            }
            for frequency in frequencies_hz {
                validate_frequency(*frequency, rate)?;
            }
            let scale = amplitude / frequencies_hz.len() as f32;
            for (index, sample) in samples.iter_mut().enumerate() {
                let time = index as f32 / rate as f32;
                *sample = frequencies_hz.iter().map(|frequency| {
                    waveform(TAU * frequency * time, *shape, rate, *frequency)
                }).sum::<f32>() * scale;
            }
        }
        SourceSpec::HarmonicStack { fundamental_hz, partials, waveform: shape } => {
            validate_frequency(*fundamental_hz, rate)?;
            if *partials == 0 || *partials > MAX_FREQUENCIES {
                return Err("harmonic stack requires between 1 and 32 partials");
            }
            let frequencies: Vec<f32> = (1..=*partials)
                .map(|partial| *fundamental_hz * partial as f32)
                .collect();
            for frequency in &frequencies {
                validate_frequency(*frequency, rate)?;
            }
            let scale = amplitude / frequencies.len() as f32;
            for (index, sample) in samples.iter_mut().enumerate() {
                let time = index as f32 / rate as f32;
                *sample = frequencies.iter().map(|frequency| {
                    waveform(TAU * frequency * time, *shape, rate, *frequency)
                }).sum::<f32>() * scale;
            }
        }
        SourceSpec::FrequencySweep { start_hz, end_hz } => {
            validate_frequency(*start_hz, rate)?;
            validate_frequency(*end_hz, rate)?;
            let duration = count as f32 / rate as f32;
            let slope = (end_hz - start_hz) / duration;
            let mut phase = 0.0_f32;
            for (index, sample) in samples.iter_mut().enumerate() {
                let time = index as f32 / rate as f32;
                phase += TAU * (start_hz + slope * time) / rate as f32;
                *sample = phase.sin() * amplitude;
            }
        }
        SourceSpec::AmplitudeModulated { carrier_hz, modulation_hz, depth } => {
            validate_frequency(*carrier_hz, rate)?;
            validate_frequency(*modulation_hz, rate)?;
            if !depth.is_finite() || !(0.0..=1.0).contains(depth) {
                return Err("modulation depth must be finite and in [0, 1]");
            }
            for (index, sample) in samples.iter_mut().enumerate() {
                let time = index as f32 / rate as f32;
                let envelope = (1.0 - depth) + depth * (0.5 + 0.5 * (TAU * modulation_hz * time).sin());
                *sample = (TAU * carrier_hz * time).sin() * envelope * amplitude;
            }
        }
        SourceSpec::PulseTrain { frequency_hz, pulse_width } => {
            validate_frequency(*frequency_hz, rate)?;
            if !pulse_width.is_finite() || !(0.01..=0.99).contains(pulse_width) {
                return Err("pulse width must be finite and in [0.01, 0.99]");
            }
            for (index, sample) in samples.iter_mut().enumerate() {
                let phase = (index as f32 * frequency_hz / rate as f32).fract();
                *sample = if phase < *pulse_width { amplitude } else { -amplitude };
            }
        }
        SourceSpec::SampleHold { update_rate_hz, seed } => {
            validate_frequency(*update_rate_hz, rate)?;
            let mut state = *seed;
            let mut held = 0.0_f32;
            let mut previous_step = usize::MAX;
            for (index, sample) in samples.iter_mut().enumerate() {
                let step = (index as f32 / rate as f32 * update_rate_hz).floor() as usize;
                if step != previous_step {
                    held = random_unit(&mut state) * 2.0 - 1.0;
                    previous_step = step;
                }
                *sample = held * amplitude;
            }
        }
    }

    // Shared peak headroom: deterministic and never amplifies quiet sources.
    let current_peak = samples.iter().fold(0.0_f32, |peak, value| peak.max(value.abs()));
    if current_peak > 0.95 {
        let scale = 0.95 / current_peak;
        for sample in &mut samples { *sample *= scale; }
    }
    Ok(RenderedSource { sample_rate: rate, samples })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seeded_rng_matches_typescript_mulberry32_golden_vector() {
        let mut state = 0x71e91_u64;
        let expected = [
            0.5366798043_f32,
            0.5893151164_f32,
            0.0286440160_f32,
            0.9205579758_f32,
            0.8374115229_f32,
        ];
        for value in expected {
            assert!((random_unit(&mut state) - value).abs() < 1e-7);
        }
    }
}
