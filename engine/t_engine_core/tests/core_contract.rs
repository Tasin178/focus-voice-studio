use t_engine_core::{
    apply_gain, peak, render_source, rms, soft_limit, EngineConfig, NoiseColor, SourceSpec, Waveform,
    ENGINE_API_VERSION,
};

fn config() -> EngineConfig {
    EngineConfig { sample_rate: 48_000, duration_seconds: 0.1, amplitude: 0.2 }
}

#[test]
fn api_contract_is_versioned() {
    assert_eq!(ENGINE_API_VERSION, 1);
}

#[test]
fn seeded_noise_is_deterministic_and_bounded() {
    for color in [NoiseColor::White, NoiseColor::Pink, NoiseColor::Brown, NoiseColor::Blue, NoiseColor::Violet] {
        let spec = SourceSpec::Noise { color, seed: 42 };
        let first = render_source(&spec, config()).unwrap();
        let second = render_source(&spec, config()).unwrap();
        assert_eq!(first, second);
        assert!(first.samples.iter().all(|sample| sample.is_finite() && sample.abs() <= 0.95));
    }
}

#[test]
fn oscillator_and_multi_tone_render_finite_pcm() {
    for shape in [Waveform::Sine, Waveform::Triangle, Waveform::Square, Waveform::Sawtooth] {
        let rendered = render_source(&SourceSpec::Oscillator {
            frequency_hz: 440.0, waveform: shape, phase_radians: 0.0,
        }, config()).unwrap();
        assert_eq!(rendered.samples.len(), 4_800);
        assert!(rendered.samples.iter().all(|sample| sample.is_finite()));
    }
    let harmonic_stack = render_source(&SourceSpec::HarmonicStack {
        fundamental_hz: 110.0, partials: 5, waveform: Waveform::Sine,
    }, config()).unwrap();
    assert_eq!(harmonic_stack.samples.len(), 4_800);
    assert!(peak(&harmonic_stack.samples) <= 0.2);

    let near_nyquist = render_source(&SourceSpec::Oscillator {
        frequency_hz: 90_000.0, waveform: Waveform::Square, phase_radians: 0.0,
    }, EngineConfig { sample_rate: 192_000, duration_seconds: 0.01, amplitude: 0.2 }).unwrap();
    assert!(near_nyquist.samples.iter().any(|sample| sample.abs() > 0.0));

    let mix = render_source(&SourceSpec::MultiTone {
        frequencies_hz: vec![220.0, 440.0, 660.0], waveform: Waveform::Sine,
    }, config()).unwrap();
    assert!(peak(&mix.samples) <= 0.2);
}

#[test]
fn modulation_and_noise_variants_are_renderable() {
    let cases = [
        SourceSpec::LowPassNoise { cutoff_hz: 800.0, seed: 1 },
        SourceSpec::FrequencySweep { start_hz: 80.0, end_hz: 1_200.0 },
        SourceSpec::AmplitudeModulated { carrier_hz: 440.0, modulation_hz: 4.0, depth: 0.7 },
        SourceSpec::PulseTrain { frequency_hz: 2.0, pulse_width: 0.25 },
        SourceSpec::SampleHold { update_rate_hz: 5.0, seed: 9 },
    ];
    for spec in cases {
        let rendered = render_source(&spec, config()).unwrap();
        assert_eq!(rendered.samples.len(), 4_800);
        assert!(rendered.samples.iter().all(|sample| sample.is_finite()));
    }
}

#[test]
fn rejects_invalid_parameters_before_rendering() {
    let mut invalid = config();
    invalid.sample_rate = 7_999;
    assert!(render_source(&SourceSpec::Noise { color: NoiseColor::White, seed: 0 }, invalid).is_err());
    let mut invalid = config();
    invalid.duration_seconds = f32::NAN;
    assert!(render_source(&SourceSpec::Noise { color: NoiseColor::White, seed: 0 }, invalid).is_err());
    let invalid_frequency = SourceSpec::Oscillator {
        frequency_hz: 24_000.0, waveform: Waveform::Sine, phase_radians: 0.0,
    };
    assert!(render_source(&invalid_frequency, config()).is_err());
    let invalid_depth = SourceSpec::AmplitudeModulated {
        carrier_hz: 440.0, modulation_hz: 4.0, depth: 1.1,
    };
    assert!(render_source(&invalid_depth, config()).is_err());
    let invalid_stack = SourceSpec::HarmonicStack {
        fundamental_hz: 1_000.0, partials: 32, waveform: Waveform::Sine,
    };
    assert!(render_source(&invalid_stack, config()).is_err());
}

#[test]
fn dsp_helpers_validate_before_mutating() {
    let mut samples = [0.25, -0.5, 0.1];
    assert!((rms(&samples) - 0.32787).abs() < 0.001);
    assert!(apply_gain(&mut samples, f32::NAN).is_err());
    assert_eq!(samples, [0.25, -0.5, 0.1]);
    apply_gain(&mut samples, 2.0).unwrap();
    assert_eq!(peak(&samples), 1.0);
    soft_limit(&mut samples, 0.8).unwrap();
    assert!((peak(&samples) - 0.8).abs() < 0.0001);
}
