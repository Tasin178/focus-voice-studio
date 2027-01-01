class TEngineProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.ready = false;
    this.disposed = false;
    this.engine = 0;
    this.maxFrames = 2048;
    this.layerIds = [];
    this.inputBase = 0;
    this.inputPtrsPtr = 0;
    this.layerIdsPtr = 0;
    this.outputPtr = 0;
    this.port.onmessage = (event) => {
      const message = event.data || {};
      if (message.type === "dispose") this.dispose();
      if (message.type === "schedule" && this.ready) {
        const status = this.wasm.t_engine_schedule(this.engine, message.layerId, message.target, message.curve,
          BigInt(message.startFrame), BigInt(message.endFrame), message.startValue, message.endValue);
        this.port.postMessage({ type: "automation-result", requestId: message.requestId, status });
      }
      if (message.type === "cancel-automation" && this.ready) {
        const status = this.wasm.t_engine_cancel_automation(this.engine, message.layerId, message.target);
        this.port.postMessage({ type: "automation-result", requestId: message.requestId, status });
      }
    };
    this.initialize(options.processorOptions?.wasmUrl, options.processorOptions?.graph).catch((error) => {
      this.port.postMessage({ type: "error", message: String(error) });
    });
  }

  allocateGraphArray(wasm, values, stride, writer) {
    const words = Math.max(1, Math.ceil(values.length * stride / 8));
    const ptr = wasm.t_engine_alloc_words(words);
    if (!ptr) throw new Error("Unable to allocate WASM graph descriptors.");
    const view = new DataView(wasm.memory.buffer, ptr, values.length * stride);
    values.forEach((value, index) => writer(view, index * stride, value));
    return { ptr, words };
  }

  async initialize(wasmUrl, graph) {
    if (!wasmUrl) throw new Error("Missing embedded T_Engine WASM URL.");
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error("Unable to load T_Engine WASM: " + response.status);
    const bytes = await response.arrayBuffer();
    const result = await WebAssembly.instantiate(bytes, {});
    this.wasm = result.instance.exports;
    if (this.disposed) return;
    const spec = graph || {
      layers: [{ id: 1, busId: 0, gain: 1, pan: 0, muted: false, processors: [] }],
      buses: [{ id: 0, parentId: null, processors: [] }], sends: []
    };
    this.layerIds = spec.layers.map((layer) => layer.id);
    if (!this.layerIds.length || this.layerIds.length > 64) throw new Error("Graph must contain 1–64 layers.");
    const processors = [];
    const layerDescriptors = spec.layers.map((layer) => {
      const start = processors.length;
      (layer.processors || []).forEach((processor) => processors.push(processor));
      return { id: layer.id, busId: layer.busId, gain: layer.gain ?? 1, pan: layer.pan ?? 0,
        muted: !!layer.muted, processorStart: start, processorCount: processors.length - start };
    });
    const busDescriptors = (spec.buses || []).map((bus) => {
      const start = processors.length;
      (bus.processors || []).forEach((processor) => processors.push(processor));
      return { id: bus.id, parentId: bus.parentId ?? 0, hasParent: bus.parentId == null ? 0 : 1,
        processorStart: start, processorCount: processors.length - start };
    });
    const layerArray = this.allocateGraphArray(this.wasm, layerDescriptors, 28, (v, o, x) => {
      [x.id,x.busId].forEach((n,i)=>v.setUint32(o+i*4,n,true));
      v.setFloat32(o+8,x.gain,true); v.setFloat32(o+12,x.pan,true);
      [x.muted?1:0,x.processorStart,x.processorCount].forEach((n,i)=>v.setUint32(o+16+i*4,n,true));
    });
    const busArray = this.allocateGraphArray(this.wasm, busDescriptors, 20, (v,o,x) => {
      [x.id,x.parentId,x.hasParent,x.processorStart,x.processorCount].forEach((n,i)=>v.setUint32(o+i*4,n,true));
    });
    const sendArray = this.allocateGraphArray(this.wasm, spec.sends || [], 12, (v,o,x) => {
      [x.layerId,x.busId].forEach((n,i)=>v.setUint32(o+i*4,n,true));
      v.setFloat32(o+8,x.level,true);
    });
    const processorArray = this.allocateGraphArray(this.wasm, processors, 16, (v,o,x) => {
      const kinds = { gain:0, lowPass:1, highPass:2, softClip:3, delay:4 };
      const kind = typeof x.kind === "number" ? x.kind : kinds[x.kind];
      if (kind === undefined) throw new Error("Unknown processor kind: " + x.kind);
      v.setUint32(o,kind,true); v.setFloat32(o+4,x.valueA ?? x.gain ?? x.cutoffHz ?? x.drive ?? x.feedback ?? 0,true);
      v.setFloat32(o+8,x.valueB ?? x.wet ?? 0,true); v.setUint32(o+12,x.frames ?? x.delayFrames ?? 0,true);
    });
    try {
      this.engine = this.wasm.t_engine_create_graph(sampleRate,this.maxFrames,
        layerArray.ptr,layerDescriptors.length,busArray.ptr,busDescriptors.length,
        sendArray.ptr,(spec.sends || []).length,processorArray.ptr,processors.length,512);
    } finally {
      this.wasm.t_engine_dealloc_words(layerArray.ptr,layerArray.words);
      this.wasm.t_engine_dealloc_words(busArray.ptr,busArray.words);
      this.wasm.t_engine_dealloc_words(sendArray.ptr,sendArray.words);
      this.wasm.t_engine_dealloc_words(processorArray.ptr,processorArray.words);
    }
    if (!this.engine) throw new Error("Rust rejected the supplied DSP graph.");
    this.inputBase = this.wasm.t_engine_alloc(this.maxFrames * this.layerIds.length);
    this.outputPtr = this.wasm.t_engine_alloc(this.maxFrames * 2);
    this.layerIdsPtr = this.wasm.t_engine_alloc_words(Math.ceil(this.layerIds.length * 4 / 8));
    this.inputPtrsPtr = this.wasm.t_engine_alloc_words(Math.ceil(this.layerIds.length * 4 / 8));
    if (!this.inputBase || !this.outputPtr || !this.layerIdsPtr || !this.inputPtrsPtr) throw new Error("Unable to allocate WASM audio buffers.");
    this.refreshViews();
    this.layerIdsView.set(this.layerIds);
    for (let i=0;i<this.layerIds.length;i++) this.inputPtrsView[i] = this.inputBase + i*this.maxFrames*4;
    this.frameCursor = currentFrame;
    this.ready = true;
    this.port.postMessage({ type: "ready", apiVersion: 1, layers: this.layerIds });
  }

  refreshViews() {
    const memory = this.wasm.memory.buffer;
    this.inputView = new Float32Array(memory,this.inputBase,this.maxFrames*this.layerIds.length);
    this.outputView = new Float32Array(memory,this.outputPtr,this.maxFrames*2);
    this.layerIdsView = new Uint32Array(memory,this.layerIdsPtr,this.layerIds.length);
    this.inputPtrsView = new Uint32Array(memory,this.inputPtrsPtr,this.layerIds.length);
  }

  process(inputs, outputs) {
    const output = outputs[0];
    if (!output || !output.length) return true;
    const frames = output[0].length;
    if (!this.ready || frames > this.maxFrames) {
      for (const channel of output) channel.fill(0);
      return true;
    }
    if (this.wasm.memory.buffer !== this.inputView.buffer) this.refreshViews();
    for (let layer=0;layer<this.layerIds.length;layer++) {
      const channel = inputs[layer]?.[0];
      const offset = layer*this.maxFrames;
      if (channel) this.inputView.set(channel.subarray(0,frames),offset);
      else this.inputView.fill(0,offset,offset+frames);
    }
    const status = this.wasm.t_engine_process_multi(this.engine,this.layerIdsPtr,this.inputPtrsPtr,
      this.layerIds.length,frames,this.outputPtr,BigInt(this.frameCursor));
    if (status !== 0) {
      for (const channel of output) channel.fill(0);
      this.port.postMessage({ type: "process-error", status });
      return true;
    }
    for (let frame=0;frame<frames;frame++) {
      if(output[0]) output[0][frame]=this.outputView[frame*2];
      if(output[1]) output[1][frame]=this.outputView[frame*2+1];
    }
    this.frameCursor += frames;
    return true;
  }

  dispose() {
    this.disposed = true;
    if (!this.wasm) return;
    if (this.engine) this.wasm.t_engine_destroy(this.engine);
    if (this.inputBase) this.wasm.t_engine_dealloc(this.inputBase,this.maxFrames*this.layerIds.length);
    if (this.outputPtr) this.wasm.t_engine_dealloc(this.outputPtr,this.maxFrames*2);
    if (this.layerIdsPtr) this.wasm.t_engine_dealloc_words(this.layerIdsPtr,Math.ceil(this.layerIds.length*4/8));
    if (this.inputPtrsPtr) this.wasm.t_engine_dealloc_words(this.inputPtrsPtr,Math.ceil(this.layerIds.length*4/8));
    this.engine=0; this.inputBase=0; this.outputPtr=0; this.layerIdsPtr=0; this.inputPtrsPtr=0; this.ready=false;
  }
}
registerProcessor("t-engine-wasm", TEngineProcessor);
