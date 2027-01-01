//! Validated, bounded multi-layer DSP graph and block processor.
//!
//! The graph is configured off the audio thread. Processing uses preallocated
//! buffers and processor state; process_block performs no heap allocation.

const MAX_LAYERS: usize = 64;
const MAX_BUSES: usize = 32;
const MAX_SENDS: usize = 128;
const MAX_PROCESSORS: usize = 16;
const MAX_BLOCK_FRAMES: usize = 8192;

#[derive(Clone, Debug, PartialEq)]
pub enum ProcessorSpec {
    Gain { gain: f32 },
    LowPass { cutoff_hz: f32 },
    HighPass { cutoff_hz: f32 },
    SoftClip { drive: f32 },
    Delay { delay_frames: usize, feedback: f32, wet: f32 },
}

#[derive(Clone, Debug, PartialEq)]
pub struct LayerSpec {
    pub id: u32,
    pub bus_id: u32,
    pub gain: f32,
    /// Equal-power pan in [-1, 1].
    pub pan: f32,
    pub muted: bool,
    pub processors: Vec<ProcessorSpec>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct BusSpec {
    pub id: u32,
    /// None means this bus feeds the graph output.
    pub parent_bus: Option<u32>,
    pub processors: Vec<ProcessorSpec>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SendSpec {
    pub layer_id: u32,
    pub bus_id: u32,
    pub level: f32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct GraphSpec {
    pub sample_rate: u32,
    pub max_block_frames: usize,
    pub layers: Vec<LayerSpec>,
    pub buses: Vec<BusSpec>,
    pub sends: Vec<SendSpec>,
}

impl Default for GraphSpec {
    fn default() -> Self {
        Self {
            sample_rate: 48_000,
            max_block_frames: 512,
            layers: Vec::new(),
            buses: vec![BusSpec { id: 0, parent_bus: None, processors: Vec::new() }],
            sends: Vec::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GraphValidationError(pub &'static str);

fn validate_chain(chain: &[ProcessorSpec], sample_rate: u32) -> Result<(), GraphValidationError> {
    if chain.len() > MAX_PROCESSORS {
        return Err(GraphValidationError("processor chain exceeds 16 inserts"));
    }
    for processor in chain {
        match processor {
            ProcessorSpec::Gain { gain } if !gain.is_finite() || !(0.0..=16.0).contains(gain) =>
                return Err(GraphValidationError("processor gain must be in [0, 16]")),
            ProcessorSpec::LowPass { cutoff_hz } | ProcessorSpec::HighPass { cutoff_hz }
                if !cutoff_hz.is_finite() || *cutoff_hz <= 0.0 || *cutoff_hz >= sample_rate as f32 * 0.49 =>
                return Err(GraphValidationError("filter cutoff must be below 0.49 * sample rate")),
            ProcessorSpec::SoftClip { drive } if !drive.is_finite() || !(0.01..=32.0).contains(drive) =>
                return Err(GraphValidationError("soft clip drive must be in [0.01, 32]")),
            ProcessorSpec::Delay { delay_frames, feedback, wet }
                if *delay_frames == 0 || *delay_frames > sample_rate as usize * 10
                    || !feedback.is_finite() || !(-0.95..=0.95).contains(feedback)
                    || !wet.is_finite() || !(0.0..=1.0).contains(wet) =>
                return Err(GraphValidationError("delay settings are outside safe bounds")),
            _ => {}
        }
    }
    Ok(())
}

impl GraphSpec {
    /// Validate references, limits, processor parameters and bus acyclicity.
    pub fn validate(&self) -> Result<Vec<u32>, GraphValidationError> {
        if !(8_000..=192_000).contains(&self.sample_rate) {
            return Err(GraphValidationError("sample rate must be between 8kHz and 192kHz"));
        }
        if self.max_block_frames == 0 || self.max_block_frames > MAX_BLOCK_FRAMES {
            return Err(GraphValidationError("block size must be in [1, 8192]"));
        }
        if self.layers.len() > MAX_LAYERS || self.buses.is_empty() || self.buses.len() > MAX_BUSES
            || self.sends.len() > MAX_SENDS {
            return Err(GraphValidationError("graph exceeds layer, bus or send limits"));
        }
        if self.buses.iter().filter(|bus| bus.parent_bus.is_none()).count() != 1 {
            return Err(GraphValidationError("graph must have exactly one output bus"));
        }
        for (i, bus) in self.buses.iter().enumerate() {
            if self.buses[..i].iter().any(|other| other.id == bus.id) {
                return Err(GraphValidationError("bus IDs must be unique"));
            }
            validate_chain(&bus.processors, self.sample_rate)?;
            if let Some(parent) = bus.parent_bus {
                if parent == bus.id || !self.buses.iter().any(|candidate| candidate.id == parent) {
                    return Err(GraphValidationError("bus parent is missing or self-referential"));
                }
            }
        }
        for (i, layer) in self.layers.iter().enumerate() {
            if self.layers[..i].iter().any(|other| other.id == layer.id) {
                return Err(GraphValidationError("layer IDs must be unique"));
            }
            if !self.buses.iter().any(|bus| bus.id == layer.bus_id) {
                return Err(GraphValidationError("layer references an unknown bus"));
            }
            if !layer.gain.is_finite() || !(0.0..=16.0).contains(&layer.gain)
                || !layer.pan.is_finite() || !(-1.0..=1.0).contains(&layer.pan) {
                return Err(GraphValidationError("layer gain or pan is outside bounds"));
            }
            validate_chain(&layer.processors, self.sample_rate)?;
        }
        for (i, send) in self.sends.iter().enumerate() {
            if self.sends[..i].iter().any(|other| other.layer_id == send.layer_id && other.bus_id == send.bus_id) {
                return Err(GraphValidationError("duplicate layer send"));
            }
            if !self.layers.iter().any(|layer| layer.id == send.layer_id)
                || !self.buses.iter().any(|bus| bus.id == send.bus_id) {
                return Err(GraphValidationError("send references an unknown layer or bus"));
            }
            if !send.level.is_finite() || !(0.0..=4.0).contains(&send.level) {
                return Err(GraphValidationError("send level must be in [0, 4]"));
            }
        }
        // DFS by following parent edges; emit children before parents for mixing.
        let mut order = Vec::with_capacity(self.buses.len());
        let mut visiting = Vec::new();
        let mut visited = Vec::new();
        for bus in &self.buses {
            visit_bus(bus.id, &self.buses, &mut visiting, &mut visited, &mut order)?;
        }
        Ok(order)
    }
}

fn visit_bus(
    id: u32, buses: &[BusSpec], visiting: &mut Vec<u32>, visited: &mut Vec<u32>,
    order: &mut Vec<u32>,
) -> Result<(), GraphValidationError> {
    if visited.contains(&id) { return Ok(()); }
    if visiting.contains(&id) { return Err(GraphValidationError("bus routing contains a cycle")); }
    visiting.push(id);
    let bus = buses.iter().find(|bus| bus.id == id)
        .ok_or(GraphValidationError("unknown bus"))?;
    // Child buses must be mixed before their parent bus is processed.
    order.push(id);
    if let Some(parent) = bus.parent_bus {
        visit_bus(parent, buses, visiting, visited, order)?;
    }
    visiting.pop();
    visited.push(id);
    Ok(())
}

#[derive(Clone, Debug)]
enum ProcessorState {
    Stateless,
    Filter { z1: f32, previous_input: f32, alpha: f32 },
    Delay { ring: Vec<f32>, cursor: usize },
}

impl ProcessorState {
    fn new(spec: &ProcessorSpec, sample_rate: u32) -> Self {
        match spec {
            ProcessorSpec::LowPass { cutoff_hz } | ProcessorSpec::HighPass { cutoff_hz } => {
                let alpha = 1.0 - (-std::f32::consts::TAU * cutoff_hz / sample_rate as f32).exp();
                Self::Filter { z1: 0.0, previous_input: 0.0, alpha }
            }
            ProcessorSpec::Delay { delay_frames, .. } => Self::Delay {
                ring: vec![0.0; *delay_frames * 2], cursor: 0,
            },
            _ => Self::Stateless,
        }
    }

    fn process(&mut self, spec: &ProcessorSpec, input: f32) -> f32 {
        match (self, spec) {
            (Self::Stateless, ProcessorSpec::Gain { gain }) => input * gain,
            (Self::Stateless, ProcessorSpec::SoftClip { drive }) => (input * drive).tanh() / drive.tanh(),
            (Self::Filter { z1, alpha, .. }, ProcessorSpec::LowPass { .. }) => {
                *z1 += *alpha * (input - *z1); *z1
            }
            (Self::Filter { z1, previous_input, alpha }, ProcessorSpec::HighPass { .. }) => {
                *z1 = *alpha * (*z1 + input - *previous_input);
                *previous_input = input; *z1
            }
            (Self::Delay { ring, cursor }, ProcessorSpec::Delay { feedback, wet, .. }) => {
                let delayed = ring[*cursor];
                ring[*cursor] = input + delayed * feedback;
                *cursor += 1;
                if *cursor == ring.len() { *cursor = 0; }
                input * (1.0 - wet) + delayed * wet
            }
            _ => input,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AutomationTarget { LayerGain, LayerPan }

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AutomationCurve { Step, Linear, Exponential }

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct AutomationEvent {
    pub layer_id: u32,
    pub target: AutomationTarget,
    pub start_frame: u64,
    pub end_frame: u64,
    pub start_value: f32,
    pub end_value: f32,
    pub curve: AutomationCurve,
}

impl AutomationEvent {
    pub fn validate(&self) -> Result<(), GraphValidationError> {
        if self.end_frame <= self.start_frame || !self.start_value.is_finite() || !self.end_value.is_finite() {
            return Err(GraphValidationError("automation frame range or value is invalid"));
        }
        let bounds = match self.target {
            AutomationTarget::LayerGain => 0.0..=16.0,
            AutomationTarget::LayerPan => -1.0..=1.0,
        };
        if !bounds.contains(&self.start_value) || !bounds.contains(&self.end_value) {
            return Err(GraphValidationError("automation value is outside target bounds"));
        }
        if self.curve == AutomationCurve::Exponential && (self.start_value <= 0.0 || self.end_value <= 0.0) {
            return Err(GraphValidationError("exponential automation requires positive values"));
        }
        Ok(())
    }

    fn value_at(&self, frame: u64) -> f32 {
        if frame <= self.start_frame { return self.start_value; }
        if frame >= self.end_frame || self.end_frame == self.start_frame { return self.end_value; }
        let t = (frame - self.start_frame) as f32 / (self.end_frame - self.start_frame) as f32;
        match self.curve {
            AutomationCurve::Step => self.start_value,
            AutomationCurve::Linear => self.start_value + (self.end_value - self.start_value) * t,
            AutomationCurve::Exponential => self.start_value * (self.end_value / self.start_value).powf(t),
        }
    }
}

struct LayerRuntime {
    spec: LayerSpec,
    states: Vec<ProcessorState>,
    gain: f32,
    pan: f32,
}

struct BusRuntime {
    spec: BusSpec,
    states: Vec<ProcessorState>,
    buffer: Vec<f32>,
}

/// Mutable real-time graph. Construct/reconfigure outside the audio callback.
pub struct GraphRuntime {
    sample_rate: u32,
    max_block_frames: usize,
    layers: Vec<LayerRuntime>,
    buses: Vec<BusRuntime>,
    sends: Vec<SendSpec>,
    bus_order: Vec<u32>,
    automation: Vec<AutomationEvent>,
    automation_capacity: usize,
}

impl GraphRuntime {
    pub fn new(spec: GraphSpec, automation_capacity: usize) -> Result<Self, GraphValidationError> {
        let bus_order = spec.validate()?;
        let sample_rate = spec.sample_rate;
        let max_block_frames = spec.max_block_frames;
        let layers = spec.layers.into_iter().map(|layer| {
            let states = layer.processors.iter().map(|p| ProcessorState::new(p, sample_rate)).collect();
            LayerRuntime { gain: layer.gain, pan: layer.pan, spec: layer, states }
        }).collect();
        let buses = spec.buses.into_iter().map(|bus| {
            let states = bus.processors.iter().flat_map(|processor| [
                ProcessorState::new(processor, sample_rate),
                ProcessorState::new(processor, sample_rate),
            ]).collect();
            BusRuntime { spec: bus, states, buffer: vec![0.0; max_block_frames * 2] }
        }).collect();
        Ok(Self {
            sample_rate, max_block_frames, layers, buses, sends: spec.sends,
            bus_order, automation: Vec::with_capacity(automation_capacity),
            automation_capacity,
        })
    }

    pub fn schedule(&mut self, event: AutomationEvent) -> Result<(), GraphValidationError> {
        event.validate()?;
        if !self.layers.iter().any(|layer| layer.spec.id == event.layer_id) {
            return Err(GraphValidationError("automation references an unknown layer"));
        }
        if self.automation.len() >= self.automation_capacity {
            return Err(GraphValidationError("automation queue capacity reached"));
        }
        self.automation.push(event);
        Ok(())
    }

    pub fn cancel_automation(&mut self, layer_id: u32, target: AutomationTarget) {
        self.automation.retain(|event| event.layer_id != layer_id || event.target != target);
    }

    pub fn sample_rate(&self) -> u32 { self.sample_rate }

    /// Mix one mono input slice per configured layer into interleaved stereo output.
    /// The caller supplies output buffers. Input slices may be shorter than the block;
    /// missing frames are treated as silence. No allocation occurs in this method.
    pub fn process_block(
        &mut self, inputs: &[(u32, &[f32])], output: &mut [f32], start_frame: u64,
    ) -> Result<usize, GraphValidationError> {
        if output.len() % 2 != 0 {
            return Err(GraphValidationError("stereo output must have an even sample count"));
        }
        let frames = output.len() / 2;
        if frames > self.max_block_frames {
            return Err(GraphValidationError("block exceeds preallocated maximum"));
        }
        for bus in &mut self.buses { bus.buffer[..frames * 2].fill(0.0); }
        for layer_index in 0..self.layers.len() {
            let layer_id = self.layers[layer_index].spec.id;
            let input = inputs.iter().find(|(id, _)| *id == layer_id).map(|(_, data)| *data);
            if self.layers[layer_index].spec.muted { continue; }
            let bus_id = self.layers[layer_index].spec.bus_id;
            let bus_index = self.buses.iter().position(|bus| bus.spec.id == bus_id).unwrap();
            let layer = &mut self.layers[layer_index];
            for frame in 0..frames {
                let absolute_frame = start_frame.saturating_add(frame as u64);
                let mut gain = layer.gain;
                let mut pan = layer.pan;
                for event in self.automation.iter().filter(|event| event.layer_id == layer_id && absolute_frame >= event.start_frame) {
                    let value = event.value_at(absolute_frame);
                    match event.target {
                        AutomationTarget::LayerGain => gain = value,
                        AutomationTarget::LayerPan => pan = value,
                    }
                }
                let left_pan = ((1.0 + pan) * 0.25 * std::f32::consts::PI).cos();
                let right_pan = ((1.0 + pan) * 0.25 * std::f32::consts::PI).sin();
                let mut sample = input.and_then(|data| data.get(frame)).copied().unwrap_or(0.0) * gain;
                for (spec, state) in layer.spec.processors.iter().zip(layer.states.iter_mut()) {
                    sample = state.process(spec, sample);
                }
                let left = sample * left_pan;
                let right = sample * right_pan;
                let offset = frame * 2;
                self.buses[bus_index].buffer[offset] += left;
                self.buses[bus_index].buffer[offset + 1] += right;
                for send in self.sends.iter().filter(|send| send.layer_id == layer_id) {
                    let send_index = self.buses.iter().position(|bus| bus.spec.id == send.bus_id).unwrap();
                    self.buses[send_index].buffer[offset] += left * send.level;
                    self.buses[send_index].buffer[offset + 1] += right * send.level;
                }
            }
        }
        // Child buses are mixed into parents only after their own inserts run.
        for bus_id in &self.bus_order {
            let index = self.buses.iter().position(|bus| bus.spec.id == *bus_id).unwrap();
            let bus = &mut self.buses[index];
            for frame in 0..frames {
                let offset = frame * 2;
                for channel in 0..2 {
                    let mut sample = bus.buffer[offset + channel];
                    for (processor_index, spec) in bus.spec.processors.iter().enumerate() {
                        sample = bus.states[processor_index * 2 + channel].process(spec, sample);
                    }
                    bus.buffer[offset + channel] = sample;
                }
            }
            if let Some(parent_id) = bus.spec.parent_bus {
                let parent_index = self.buses.iter().position(|candidate| candidate.spec.id == parent_id).unwrap();
                // Distinct buffers; the graph validation forbids self-parenting and cycles.
                for i in 0..frames * 2 {
                    let value = self.buses[index].buffer[i];
                    self.buses[parent_index].buffer[i] += value;
                }
            }
        }
        let master = self.buses.iter().find(|bus| bus.spec.parent_bus.is_none())
            .ok_or(GraphValidationError("graph has no output bus"))?;
        output.copy_from_slice(&master.buffer[..frames * 2]);
        Ok(frames)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn simple_graph() -> GraphSpec {
        GraphSpec {
            sample_rate: 48_000, max_block_frames: 64,
            layers: vec![LayerSpec { id: 1, bus_id: 10, gain: 1.0, pan: 0.0, muted: false, processors: vec![] }],
            buses: vec![
                BusSpec { id: 10, parent_bus: Some(0), processors: vec![] },
                BusSpec { id: 0, parent_bus: None, processors: vec![] },
            ],
            sends: vec![],
        }
    }

    #[test]
    fn graph_routes_layer_to_master() {
        let mut graph = GraphRuntime::new(simple_graph(), 8).unwrap();
        let input = [0.25_f32, -0.25, 0.5, -0.5];
        let mut output = [0.0_f32; 8];
        graph.process_block(&[(1, &input)], &mut output, 0).unwrap();
        assert!((output[0] - 0.25 * std::f32::consts::FRAC_1_SQRT_2).abs() < 1e-5);
        assert!((output[1] - 0.25 * std::f32::consts::FRAC_1_SQRT_2).abs() < 1e-5);
    }

    #[test]
    fn graph_rejects_bus_cycles() {
        let mut spec = simple_graph();
        spec.buses[1].parent_bus = Some(10);
        assert!(spec.validate().is_err());
    }

    #[test]
    fn graph_rejects_multiple_output_buses() {
        let mut spec = simple_graph();
        spec.buses.push(BusSpec { id: 11, parent_bus: None, processors: Vec::new() });
        assert!(spec.validate().is_err());
    }

    #[test]
    fn stereo_bus_filters_keep_channel_state_independent() {
        let mut spec = simple_graph();
        spec.layers[0].pan = -1.0;
        spec.buses[0].processors.push(ProcessorSpec::LowPass { cutoff_hz: 1_000.0 });
        let mut graph = GraphRuntime::new(spec, 4).unwrap();
        let input = [1.0_f32, 0.0];
        let mut output = [0.0_f32; 4];
        graph.process_block(&[(1, &input)], &mut output, 0).unwrap();
        assert!(output[0] > 0.0);
        assert_eq!(output[1], 0.0);
    }

    #[test]
    fn graph_rejects_unknown_send_target() {
        let mut spec = simple_graph();
        spec.sends.push(SendSpec { layer_id: 1, bus_id: 999, level: 0.5 });
        assert!(spec.validate().is_err());
    }

    #[test]
    fn graph_supports_send_and_processor_chain() {
        let mut spec = simple_graph();
        spec.layers[0].processors.push(ProcessorSpec::Gain { gain: 0.5 });
        spec.sends.push(SendSpec { layer_id: 1, bus_id: 0, level: 0.5 });
        let mut graph = GraphRuntime::new(spec, 8).unwrap();
        let input = [0.5_f32];
        let mut output = [0.0_f32; 2];
        graph.process_block(&[(1, &input)], &mut output, 0).unwrap();
        assert!(output[0] > 0.0 && output[0] < 0.5);
    }

    #[test]
    fn automation_is_validated_and_applied_on_audio_clock() {
        let mut graph = GraphRuntime::new(simple_graph(), 2).unwrap();
        graph.schedule(AutomationEvent {
            layer_id: 1, target: AutomationTarget::LayerGain, start_frame: 0, end_frame: 48_000,
            start_value: 1.0, end_value: 0.5, curve: AutomationCurve::Linear,
        }).unwrap();
        let input = [1.0_f32; 64];
        let mut output = [0.0_f32; 128];
        graph.process_block(&[(1, &input)], &mut output, 0).unwrap();
        assert!(output[126] < output[0]);
    }

    #[test]
    fn automation_queue_is_bounded() {
        let mut graph = GraphRuntime::new(simple_graph(), 0).unwrap();
        let event = AutomationEvent {
            layer_id: 1, target: AutomationTarget::LayerPan, start_frame: 0, end_frame: 1,
            start_value: 0.0, end_value: 1.0, curve: AutomationCurve::Step,
        };
        assert!(graph.schedule(event).is_err());
    }
}
