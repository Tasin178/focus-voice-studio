//! Platform-independent DSP primitives for T_Engine.
//!
//! The render contract is deliberately small: processors receive caller-owned
//! buffers and must not allocate, block, perform I/O, or panic in process().

#![forbid(unsafe_code)]

use core::fmt;

/// Version of the stable processor contract exposed by this crate.
pub const PROCESSOR_ABI_VERSION: u32 = 1;

/// Audio format shared by graph nodes and adapters.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct AudioFormat {
    pub sample_rate_hz: f32,
    pub channels: u16,
    pub max_block_frames: usize,
}

impl AudioFormat {
    pub fn validate(self) -> Result<Self, DspError> {
        if !self.sample_rate_hz.is_finite()
            || !(8_000.0..=192_000.0).contains(&self.sample_rate_hz)
            || self.channels == 0
            || self.channels > 8
            || self.max_block_frames == 0
        {
            return Err(DspError::InvalidFormat);
        }
        Ok(self)
    }
}

/// Errors are returned during graph/configuration setup, not from the render loop.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DspError {
    InvalidFormat,
    InvalidParameter(&'static str),
    BufferLengthMismatch,
}

impl fmt::Display for DspError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidFormat => write!(f, "invalid audio format"),
            Self::InvalidParameter(name) => write!(f, "invalid parameter: {name}"),
            Self::BufferLengthMismatch => write!(f, "buffer length mismatch"),
        }
    }
}

impl std::error::Error for DspError {}

/// Caller-owned planar block. Each channel has exactly frames samples.
pub struct AudioBlock<'a> {
    pub channels: &'a mut [&'a mut [f32]],
    pub frames: usize,
}

impl AudioBlock<'_> {
    pub fn validate(&self, format: AudioFormat) -> Result<(), DspError> {
        if self.channels.len() != usize::from(format.channels)
            || self.frames > format.max_block_frames
            || self.channels.iter().any(|channel| channel.len() < self.frames)
        {
            return Err(DspError::BufferLengthMismatch);
        }
        Ok(())
    }
}

/// A processor is configured before publication and then called on the render thread.
/// Implementations must be deterministic for a fixed input and state.
pub trait AudioProcessor: Send {
    fn processor_id(&self) -> &'static str;
    fn reset(&mut self, format: AudioFormat);
    fn process(&mut self, block: &mut AudioBlock<'_>);
}

/// Stateless linear gain processor.
#[derive(Clone, Copy, Debug)]
pub struct GainProcessor {
    gain: f32,
}

impl GainProcessor {
    pub fn new(gain: f32) -> Result<Self, DspError> {
        if !gain.is_finite() || !(0.0..=16.0).contains(&gain) {
            return Err(DspError::InvalidParameter("gain"));
        }
        Ok(Self { gain })
    }

    pub fn gain(&self) -> f32 {
        self.gain
    }

    pub fn set_gain(&mut self, gain: f32) -> Result<(), DspError> {
        if !gain.is_finite() || !(0.0..=16.0).contains(&gain) {
            return Err(DspError::InvalidParameter("gain"));
        }
        self.gain = gain;
        Ok(())
    }
}

impl AudioProcessor for GainProcessor {
    fn processor_id(&self) -> &'static str {
        "t-engine.gain"
    }

    fn reset(&mut self, _format: AudioFormat) {}

    fn process(&mut self, block: &mut AudioBlock<'_>) {
        for channel in block.channels.iter_mut() {
            for sample in channel.iter_mut().take(block.frames) {
                *sample *= self.gain;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn format() -> AudioFormat {
        AudioFormat { sample_rate_hz: 48_000.0, channels: 2, max_block_frames: 128 }
    }

    #[test]
    fn validates_audio_format_and_rejects_bad_values() {
        assert_eq!(format().validate(), Ok(format()));
        assert_eq!(
            AudioFormat { sample_rate_hz: f32::NAN, ..format() }.validate(),
            Err(DspError::InvalidFormat)
        );
    }

    #[test]
    fn gain_processes_only_the_active_frame_range() {
        let mut left = [1.0, -0.5, 0.25, 99.0];
        let mut right = [0.5, 0.0, -1.0, 99.0];
        let mut channels: [&mut [f32]; 2] = [&mut left, &mut right];
        let mut block = AudioBlock { channels: &mut channels, frames: 3 };
        let mut gain = GainProcessor::new(0.5).unwrap();
        gain.process(&mut block);
        assert_eq!(left, [0.5, -0.25, 0.125, 99.0]);
        assert_eq!(right, [0.25, 0.0, -0.5, 99.0]);
    }

    #[test]
    fn gain_rejects_non_finite_and_out_of_range_values() {
        assert!(GainProcessor::new(f32::NAN).is_err());
        assert!(GainProcessor::new(16.1).is_err());
        let mut gain = GainProcessor::new(1.0).unwrap();
        assert!(gain.set_gain(f32::INFINITY).is_err());
        assert_eq!(gain.gain(), 1.0);
    }
}
