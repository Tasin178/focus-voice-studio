//! Small, allocation-free DSP helpers operating on caller-owned sample buffers.

/// Return the absolute peak amplitude. Empty buffers have a peak of zero.
pub fn peak(samples: &[f32]) -> f32 {
    samples.iter().fold(0.0_f32, |value, sample| value.max(sample.abs()))
}

/// Return root-mean-square amplitude. Empty buffers have an RMS of zero.
pub fn rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let energy = samples.iter().fold(0.0_f64, |sum, sample| {
        let value = f64::from(*sample);
        sum + value * value
    });
    (energy / samples.len() as f64).sqrt() as f32
}

/// Apply a finite linear gain in-place. Rejects invalid gain before mutating samples.
pub fn apply_gain(samples: &mut [f32], gain: f32) -> Result<(), &'static str> {
    if !gain.is_finite() || !(0.0..=16.0).contains(&gain) {
        return Err("gain must be finite and in [0, 16]");
    }
    for sample in samples {
        *sample *= gain;
    }
    Ok(())
}

/// Apply a hard safety ceiling without changing quieter samples.
pub fn soft_limit(samples: &mut [f32], ceiling: f32) -> Result<(), &'static str> {
    if !ceiling.is_finite() || !(0.01..=1.0).contains(&ceiling) {
        return Err("ceiling must be finite and in [0.01, 1]");
    }
    let current_peak = peak(samples);
    if current_peak > ceiling {
        let scale = ceiling / current_peak;
        for sample in samples {
            *sample *= scale;
        }
    }
    Ok(())
}
