//! Narrow unsafe boundary for WebAssembly memory and the safe T_Engine core.
use std::slice;
use t_engine_core::{BusSpec, GraphRuntime, GraphSpec, LayerSpec};
const MAX_FRAMES: usize = 2048;

fn make_engine(sample_rate: u32, max_frames: usize) -> Option<GraphRuntime> {
    if max_frames == 0 || max_frames > MAX_FRAMES { return None; }
    let spec = GraphSpec {
        sample_rate, max_block_frames: max_frames,
        layers: vec![LayerSpec { id: 1, bus_id: 0, gain: 1.0, pan: 0.0, muted: false, processors: Vec::new() }],
        buses: vec![BusSpec { id: 0, parent_bus: None, processors: Vec::new() }],
        sends: Vec::new(),
    };
    GraphRuntime::new(spec, 128).ok()
}

#[no_mangle]
pub extern "C" fn t_engine_create(sample_rate: u32, max_frames: usize) -> *mut GraphRuntime {
    match make_engine(sample_rate, max_frames) {
        Some(engine) => Box::into_raw(Box::new(engine)),
        None => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub extern "C" fn t_engine_alloc(sample_count: usize) -> *mut f32 {
    if sample_count == 0 || sample_count > MAX_FRAMES * 2 { return std::ptr::null_mut(); }
    let mut buffer = vec![0.0_f32; sample_count].into_boxed_slice();
    let pointer = buffer.as_mut_ptr();
    std::mem::forget(buffer);
    pointer
}

/// # Safety
/// Pointer must be a live allocation returned by t_engine_alloc with this length.
#[no_mangle]
pub unsafe extern "C" fn t_engine_dealloc(pointer: *mut f32, sample_count: usize) {
    if !pointer.is_null() && sample_count > 0 && sample_count <= MAX_FRAMES * 2 {
        let slice = std::ptr::slice_from_raw_parts_mut(pointer, sample_count);
        drop(Box::from_raw(slice));
    }
}

/// # Safety
/// Pointers must address live, aligned buffers in this WASM memory; input has frames
/// floats, output has frames * 2 floats, and engine is a live handle.
#[no_mangle]
pub unsafe extern "C" fn t_engine_process(
    engine: *mut GraphRuntime, input: *const f32, frames: usize, output: *mut f32,
) -> i32 {
    if engine.is_null() || input.is_null() || output.is_null() || frames == 0 || frames > MAX_FRAMES {
        return -1;
    }
    let input_samples = slice::from_raw_parts(input, frames);
    let output_samples = slice::from_raw_parts_mut(output, frames * 2);
    match (*engine).process_block(&[(1, input_samples)], output_samples, 0) {
        Ok(processed) if processed == frames => 0,
        _ => -2,
    }
}

/// # Safety
/// Engine must be null or a live handle returned by t_engine_create, destroyed once.
#[no_mangle]
pub unsafe extern "C" fn t_engine_destroy(engine: *mut GraphRuntime) {
    if !engine.is_null() { drop(Box::from_raw(engine)); }
}
