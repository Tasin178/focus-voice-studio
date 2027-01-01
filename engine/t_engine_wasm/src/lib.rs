//! C-ABI adapter for the complete T_Engine graph. Unsafe is isolated at this boundary.
use std::slice;
use t_engine_core::{
    AutomationCurve, AutomationEvent, AutomationTarget, BusSpec, GraphRuntime, GraphSpec,
    LayerSpec, ProcessorSpec, SendSpec,
};
const MAX_FRAMES: usize = 2048;
const MAX_LAYERS: usize = 64;
const MAX_BUSES: usize = 32;
const MAX_SENDS: usize = 128;
const MAX_PROCESSORS: usize = 1024;

#[repr(C)]
#[derive(Clone, Copy)]
pub struct LayerDesc {
    pub id: u32, pub bus_id: u32, pub gain: f32, pub pan: f32, pub muted: u32,
    pub processor_start: u32, pub processor_count: u32,
}
#[repr(C)]
#[derive(Clone, Copy)]
pub struct BusDesc {
    pub id: u32, pub parent_id: u32, pub has_parent: u32,
    pub processor_start: u32, pub processor_count: u32,
}
#[repr(C)]
#[derive(Clone, Copy)]
pub struct SendDesc { pub layer_id: u32, pub bus_id: u32, pub level: f32 }
#[repr(C)]
#[derive(Clone, Copy)]
pub struct ProcessorDesc {
    pub kind: u32, pub value_a: f32, pub value_b: f32, pub frames: u32,
}
// Processor kinds: 0 gain, 1 low-pass, 2 high-pass, 3 soft clip, 4 delay.
fn processor(desc: ProcessorDesc) -> Option<ProcessorSpec> {
    Some(match desc.kind {
        0 => ProcessorSpec::Gain { gain: desc.value_a },
        1 => ProcessorSpec::LowPass { cutoff_hz: desc.value_a },
        2 => ProcessorSpec::HighPass { cutoff_hz: desc.value_a },
        3 => ProcessorSpec::SoftClip { drive: desc.value_a },
        4 => ProcessorSpec::Delay { delay_frames: desc.frames as usize, feedback: desc.value_a, wet: desc.value_b },
        _ => return None,
    })
}
unsafe fn read_array<T: Copy>(ptr: *const T, len: usize, max: usize) -> Option<Vec<T>> {
    if len > max || (len > 0 && ptr.is_null()) { return None; }
    if len == 0 { return Some(Vec::new()); }
    Some(slice::from_raw_parts(ptr, len).to_vec())
}
fn make_legacy(sample_rate: u32, max_frames: usize) -> Option<GraphRuntime> {
    let spec = GraphSpec {
        sample_rate, max_block_frames: max_frames,
        layers: vec![LayerSpec { id: 1, bus_id: 0, gain: 1.0, pan: 0.0, muted: false, processors: Vec::new() }],
        buses: vec![BusSpec { id: 0, parent_bus: None, processors: Vec::new() }], sends: Vec::new(),
    };
    GraphRuntime::new(spec, 128).ok()
}
#[no_mangle]
pub extern "C" fn t_engine_create(sample_rate: u32, max_frames: usize) -> *mut GraphRuntime {
    if max_frames == 0 || max_frames > MAX_FRAMES { return std::ptr::null_mut(); }
    make_legacy(sample_rate, max_frames).map(|v| Box::into_raw(Box::new(v))).unwrap_or(std::ptr::null_mut())
}

/// Create a complete graph. parent_id is ignored when has_parent is zero.
/// Processor descriptors are shared and selected by each layer/bus start/count range.
/// # Safety
/// All non-empty descriptor pointers must reference aligned arrays of the stated lengths.
#[no_mangle]
pub unsafe extern "C" fn t_engine_create_graph(
    sample_rate: u32, max_frames: usize,
    layers_ptr: *const LayerDesc, layer_count: usize,
    buses_ptr: *const BusDesc, bus_count: usize,
    sends_ptr: *const SendDesc, send_count: usize,
    processors_ptr: *const ProcessorDesc, processor_count: usize,
    automation_capacity: usize,
) -> *mut GraphRuntime {
    if max_frames == 0 || max_frames > MAX_FRAMES || automation_capacity > 4096 { return std::ptr::null_mut(); }
    let Some(layers) = read_array(layers_ptr, layer_count, MAX_LAYERS) else { return std::ptr::null_mut(); };
    let Some(buses) = read_array(buses_ptr, bus_count, MAX_BUSES) else { return std::ptr::null_mut(); };
    let Some(sends) = read_array(sends_ptr, send_count, MAX_SENDS) else { return std::ptr::null_mut(); };
    let Some(processors) = read_array(processors_ptr, processor_count, MAX_PROCESSORS) else { return std::ptr::null_mut(); };
    let mut layer_specs = Vec::with_capacity(layers.len());
    for layer in layers {
        let start = layer.processor_start as usize;
        let end = start.saturating_add(layer.processor_count as usize);
        if end > processors.len() { return std::ptr::null_mut(); }
        let Some(chain) = processors[start..end].iter().copied().map(processor).collect::<Option<Vec<_>>>() else { return std::ptr::null_mut(); };
        layer_specs.push(LayerSpec { id: layer.id, bus_id: layer.bus_id, gain: layer.gain, pan: layer.pan, muted: layer.muted != 0, processors: chain });
    }
    let mut bus_specs = Vec::with_capacity(buses.len());
    for bus in buses {
        let start = bus.processor_start as usize;
        let end = start.saturating_add(bus.processor_count as usize);
        if end > processors.len() { return std::ptr::null_mut(); }
        let Some(chain) = processors[start..end].iter().copied().map(processor).collect::<Option<Vec<_>>>() else { return std::ptr::null_mut(); };
        bus_specs.push(BusSpec { id: bus.id, parent_bus: if bus.has_parent == 0 { None } else { Some(bus.parent_id) }, processors: chain });
    }
    let spec = GraphSpec {
        sample_rate, max_block_frames: max_frames, layers: layer_specs, buses: bus_specs,
        sends: sends.into_iter().map(|s| SendSpec { layer_id: s.layer_id, bus_id: s.bus_id, level: s.level }).collect(),
    };
    GraphRuntime::new(spec, automation_capacity).map(|v| Box::into_raw(Box::new(v))).unwrap_or(std::ptr::null_mut())
}


/// Allocate aligned descriptor storage as u64 words for the WASM host.
/// # Safety
/// The returned pointer must be released once with t_engine_dealloc_words and the same word count.
#[no_mangle]
pub extern "C" fn t_engine_alloc_words(word_count: usize) -> *mut u64 {
    if word_count == 0 || word_count > 32768 { return std::ptr::null_mut(); }
    let mut buffer = vec![0_u64; word_count].into_boxed_slice();
    let pointer = buffer.as_mut_ptr();
    std::mem::forget(buffer);
    pointer
}
/// # Safety
/// Pointer must be a live allocation returned by t_engine_alloc_words with this word count.
#[no_mangle]
pub unsafe extern "C" fn t_engine_dealloc_words(pointer: *mut u64, word_count: usize) {
    if !pointer.is_null() && word_count > 0 && word_count <= 32768 {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(pointer, word_count)));
    }
}

#[no_mangle]
pub extern "C" fn t_engine_alloc(sample_count: usize) -> *mut f32 {
    if sample_count == 0 || sample_count > MAX_FRAMES * MAX_LAYERS { return std::ptr::null_mut(); }
    let mut buffer = vec![0.0_f32; sample_count].into_boxed_slice();
    let pointer = buffer.as_mut_ptr(); std::mem::forget(buffer); pointer
}
/// # Safety
/// Pointer must be a live allocation returned by t_engine_alloc with this length.
#[no_mangle]
pub unsafe extern "C" fn t_engine_dealloc(pointer: *mut f32, sample_count: usize) {
    if !pointer.is_null() && sample_count > 0 && sample_count <= MAX_FRAMES * MAX_LAYERS {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(pointer, sample_count)));
    }
}
/// Process one input per layer. input_ptrs and layer_ids have input_count entries.
/// # Safety
/// All pointers must address valid WASM memory; outputs has frames*2 writable floats.
#[no_mangle]
pub unsafe extern "C" fn t_engine_process_multi(
    engine: *mut GraphRuntime, layer_ids: *const u32, input_ptrs: *const *const f32,
    input_count: usize, frames: usize, output: *mut f32, start_frame: u64,
) -> i32 {
    if engine.is_null() || output.is_null() || frames == 0 || frames > MAX_FRAMES || input_count > MAX_LAYERS
        || (input_count > 0 && (layer_ids.is_null() || input_ptrs.is_null())) { return -1; }
    let ids: &[u32] = if input_count == 0 { &[] } else { slice::from_raw_parts(layer_ids, input_count) };
    let ptrs: &[*const f32] = if input_count == 0 { &[] } else { slice::from_raw_parts(input_ptrs, input_count) };
    let mut inputs: [(u32, &[f32]); MAX_LAYERS] = [(0, &[]); MAX_LAYERS];
    for i in 0..input_count {
        if ptrs[i].is_null() { return -1; }
        inputs[i] = (ids[i], slice::from_raw_parts(ptrs[i], frames));
    }
    let output_slice = slice::from_raw_parts_mut(output, frames * 2);
    match (*engine).process_block(&inputs[..input_count], output_slice, start_frame) {
        Ok(done) if done == frames => 0, _ => -2,
    }
}
/// Backwards-compatible one-layer process entry point.
/// # Safety
/// Engine and PCM pointers must satisfy the same live-memory requirements as `t_engine_process_multi`.
#[no_mangle]
pub unsafe extern "C" fn t_engine_process(engine: *mut GraphRuntime, input: *const f32, frames: usize, output: *mut f32) -> i32 {
    if input.is_null() { return -1; }
    let ids = [1_u32]; let ptrs = [input];
    t_engine_process_multi(engine, ids.as_ptr(), ptrs.as_ptr(), 1, frames, output, 0)
}
/// target: 0 layer gain, 1 layer pan; curve: 0 step, 1 linear, 2 exponential.
/// # Safety
/// Engine must be a live handle returned by a create function and exclusively borrowed.
#[no_mangle]
pub unsafe extern "C" fn t_engine_schedule(
    engine: *mut GraphRuntime, layer_id: u32, target: u32, curve: u32,
    start_frame: u64, end_frame: u64, start_value: f32, end_value: f32,
) -> i32 {
    if engine.is_null() { return -1; }
    let target = match target { 0 => AutomationTarget::LayerGain, 1 => AutomationTarget::LayerPan, _ => return -1 };
    let curve = match curve { 0 => AutomationCurve::Step, 1 => AutomationCurve::Linear, 2 => AutomationCurve::Exponential, _ => return -1 };
    let event = AutomationEvent { layer_id, target, start_frame, end_frame, start_value, end_value, curve };
    (*engine).schedule(event).map(|_| 0).unwrap_or(-2)
}
/// # Safety
/// Engine must be a live handle returned by a create function and exclusively borrowed.
#[no_mangle]
pub unsafe extern "C" fn t_engine_cancel_automation(engine: *mut GraphRuntime, layer_id: u32, target: u32) -> i32 {
    if engine.is_null() { return -1; }
    let target = match target { 0 => AutomationTarget::LayerGain, 1 => AutomationTarget::LayerPan, _ => return -1 };
    (*engine).cancel_automation(layer_id, target); 0
}
/// # Safety
/// Engine must be null or a live handle returned by a create function, destroyed once.
#[no_mangle]
pub unsafe extern "C" fn t_engine_destroy(engine: *mut GraphRuntime) {
    if !engine.is_null() { drop(Box::from_raw(engine)); }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wasm_abi_processes_multiple_layers_and_chains() {
        let layers = [
            LayerDesc { id: 11, bus_id: 1, gain: 1.0, pan: -1.0, muted: 0, processor_start: 0, processor_count: 1 },
            LayerDesc { id: 22, bus_id: 2, gain: 1.0, pan: 1.0, muted: 0, processor_start: 1, processor_count: 1 },
        ];
        let buses = [
            BusDesc { id: 1, parent_id: 0, has_parent: 1, processor_start: 0, processor_count: 0 },
            BusDesc { id: 2, parent_id: 0, has_parent: 1, processor_start: 0, processor_count: 0 },
            BusDesc { id: 0, parent_id: 0, has_parent: 0, processor_start: 0, processor_count: 0 },
        ];
        let processors = [
            ProcessorDesc { kind: 0, value_a: 0.5, value_b: 0.0, frames: 0 },
            ProcessorDesc { kind: 0, value_a: 0.5, value_b: 0.0, frames: 0 },
        ];
        let engine = unsafe { t_engine_create_graph(48_000, 64, layers.as_ptr(), 2, buses.as_ptr(), 3,
            std::ptr::null(), 0, processors.as_ptr(), 2, 8) };
        assert!(!engine.is_null());
        let left = [1.0_f32; 4]; let right = [1.0_f32; 4];
        let ids = [11_u32, 22_u32]; let ptrs = [left.as_ptr(), right.as_ptr()];
        let mut output = [0.0_f32; 8];
        assert_eq!(unsafe { t_engine_process_multi(engine, ids.as_ptr(), ptrs.as_ptr(), 2, 4, output.as_mut_ptr(), 0) }, 0);
        assert!(output[0] > 0.0 && output[1] > 0.0 && output[2] > 0.0 && output[3] > 0.0);
        unsafe { t_engine_destroy(engine); }
    }
    #[test]
    fn wasm_abi_schedules_audio_clock_automation() {
        let layer = LayerDesc { id: 7, bus_id: 0, gain: 1.0, pan: 0.0, muted: 0, processor_start: 0, processor_count: 0 };
        let bus = BusDesc { id: 0, parent_id: 0, has_parent: 0, processor_start: 0, processor_count: 0 };
        let engine = unsafe { t_engine_create_graph(48_000, 64, &layer, 1, &bus, 1, std::ptr::null(), 0, std::ptr::null(), 0, 4) };
        assert!(!engine.is_null());
        assert_eq!(unsafe { t_engine_schedule(engine, 7, 0, 1, 0, 48_000, 1.0, 0.25) }, 0);
        let input = [1.0_f32; 64]; let ids = [7_u32]; let ptrs = [input.as_ptr()];
        let mut output = [0.0_f32; 128];
        assert_eq!(unsafe { t_engine_process_multi(engine, ids.as_ptr(), ptrs.as_ptr(), 1, 64, output.as_mut_ptr(), 0) }, 0);
        assert!(output[126] < output[0]);
        unsafe { t_engine_destroy(engine); }
    }
    #[test]
    fn wasm_abi_rejects_invalid_graph_descriptors() {
        let layer = LayerDesc { id: 1, bus_id: 99, gain: 1.0, pan: 0.0, muted: 0, processor_start: 0, processor_count: 0 };
        let bus = BusDesc { id: 0, parent_id: 0, has_parent: 0, processor_start: 0, processor_count: 0 };
        let engine = unsafe { t_engine_create_graph(48_000, 64, &layer, 1, &bus, 1, std::ptr::null(), 0, std::ptr::null(), 0, 4) };
        assert!(engine.is_null());
    }
}
