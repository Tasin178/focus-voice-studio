import workletSource from "./T_EngineWorklet.js?raw";
import wasmUrl from "./t_engine_wasm_bg.wasm?url";

export interface WasmAudioWorkletAdapterOptions {
  context?: AudioContext;
  maxFrames?: number;
}

export class WasmAudioWorkletAdapter {
  readonly context: AudioContext;
  readonly node: AudioWorkletNode;
  private disposed = false;

  private constructor(context: AudioContext, node: AudioWorkletNode) {
    this.context = context;
    this.node = node;
  }

  static async create(options: WasmAudioWorkletAdapterOptions = {}): Promise<WasmAudioWorkletAdapter> {
    const context = options.context ?? new AudioContext();
    if (!context.audioWorklet) throw new Error("AudioWorklet is not supported in this browser.");
    const source = workletSource.replace("__T_ENGINE_WASM_URL__", JSON.stringify(wasmUrl));
    const blobUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    try {
      await context.audioWorklet.addModule(blobUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
    const node = new AudioWorkletNode(context, "t-engine-wasm", {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
      processorOptions: { wasmUrl }
    });
    return new WasmAudioWorkletAdapter(context, node);
  }

  connect(destination: AudioNode = this.context.destination): void {
    if (this.disposed) throw new Error("Adapter has been disposed.");
    this.node.connect(destination);
  }

  disconnect(): void { this.node.disconnect(); }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.node.port.postMessage({ type: "dispose" });
    this.node.disconnect();
  }
}
