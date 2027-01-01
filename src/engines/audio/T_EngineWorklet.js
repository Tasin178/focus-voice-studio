class TEngineProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.ready = false;
    this.engine = 0;
    this.inputPtr = 0;
    this.outputPtr = 0;
    this.maxFrames = 2048;
    this.port.onmessage = (event) => {
      if (event.data?.type === "dispose") this.dispose();
    };
    this.initialize(options.processorOptions?.wasmUrl).catch((error) => {
      this.port.postMessage({ type: "error", message: String(error) });
    });
  }

  async initialize(wasmUrl) {
    if (!wasmUrl) throw new Error("Missing embedded T_Engine WASM URL.");
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error("Unable to load T_Engine WASM: " + response.status);
    const bytes = await response.arrayBuffer();
    const result = await WebAssembly.instantiate(bytes, {});
    this.wasm = result.instance.exports;
    this.engine = this.wasm.t_engine_create(sampleRate, this.maxFrames);
    this.inputPtr = this.wasm.t_engine_alloc(this.maxFrames);
    this.outputPtr = this.wasm.t_engine_alloc(this.maxFrames * 2);
    if (!this.engine || !this.inputPtr || !this.outputPtr) throw new Error("T_Engine WASM initialization failed.");
    this.ready = true;
    this.port.postMessage({ type: "ready", apiVersion: 1 });
  }

  process(inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const frames = output[0].length;
    if (!this.ready || frames > this.maxFrames) {
      for (const channel of output) channel.fill(0);
      return true;
    }
    const input = inputs[0]?.[0];
    const memory = this.wasm.memory.buffer;
    const inputView = new Float32Array(memory, this.inputPtr, frames);
    const outputView = new Float32Array(memory, this.outputPtr, frames * 2);
    if (input) inputView.set(input); else inputView.fill(0);
    const status = this.wasm.t_engine_process(this.engine, this.inputPtr, frames, this.outputPtr);
    if (status !== 0) {
      for (const channel of output) channel.fill(0);
      return true;
    }
    for (let frame = 0; frame < frames; frame++) {
      if (output[0]) output[0][frame] = outputView[frame * 2];
      if (output[1]) output[1][frame] = outputView[frame * 2 + 1];
    }
    return true;
  }

  dispose() {
    if (!this.wasm) return;
    if (this.engine) this.wasm.t_engine_destroy(this.engine);
    if (this.inputPtr) this.wasm.t_engine_dealloc(this.inputPtr, this.maxFrames);
    if (this.outputPtr) this.wasm.t_engine_dealloc(this.outputPtr, this.maxFrames * 2);
    this.engine = 0;
    this.inputPtr = 0;
    this.outputPtr = 0;
    this.ready = false;
  }
}
registerProcessor("t-engine-wasm", TEngineProcessor);
