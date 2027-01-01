#![forbid(unsafe_code)]
//! Platform-neutral building blocks for T_Engine.
//!
//! This crate deliberately has no dependency on Focus Voice Studio, a UI framework,
//! an audio device, or a particular host platform. It renders bounded mono PCM and
//! exposes deterministic DSP primitives. Real-time device I/O belongs in adapters.

mod dsp;
mod graph;
mod source;

pub use dsp::{apply_gain, peak, rms, soft_limit};
pub use graph::{
    AutomationCurve, AutomationEvent, AutomationTarget, BusSpec, GraphRuntime,
    GraphSpec, GraphValidationError, LayerSpec, ProcessorSpec, SendSpec,
};
pub use source::{
    render_source, EngineConfig, NoiseColor, RenderedSource, SourceSpec, Waveform,
    DEFAULT_SAMPLE_RATE,
};

/// Public engine contract version. Scene serialization is intentionally implemented
/// by a separate compatibility layer so the core stays independent of a JSON crate.
pub const ENGINE_API_VERSION: u32 = 1;
