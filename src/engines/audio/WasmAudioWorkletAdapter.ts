import workletSource from "./T_EngineWorklet.js?raw";
import wasmUrl from "./t_engine_wasm_bg.wasm?url";

export interface WasmAudioWorkletAdapterOptions {
  context?: AudioContext;
}

export class WasmAudioWorkletAdapter {
  readonly context: AudioContext;
  readonly node: AudioWorkletNode;
  private disposed = false;
  private oscillator: OscillatorNode | null = null;

  private constructor(context: AudioContext, node: AudioWorkletNode) {
    this.context = context;
    this.node = node;
  }

  static async create(options: WasmAudioWorkletAdapterOptions = {}): Promise<WasmAudioWorkletAdapter> {
    const context = options.context ?? new AudioContext();
    if (!context.audioWorklet) throw new Error("AudioWorklet is not supported in this browser.");
    const blobUrl = URL.createObjectURL(new Blob([workletSource], { type: "text/javascript" }));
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

  async startTestTone(frequencyHz = 220): Promise<void> {
    if (this.disposed) throw new Error("Adapter has been disposed.");
    if (!Number.isFinite(frequencyHz) || frequencyHz < 20 || frequencyHz > 20_000) throw new RangeError("Test tone frequency must be in [20, 20000] Hz.");
    await this.context.resume();
    if (this.oscillator) return;
    this.connect();
    const oscillator = this.context.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.value = frequencyHz;
    oscillator.connect(this.node);
    oscillator.start();
    this.oscillator = oscillator;
  }

  stopTestTone(): void {
    if (!this.oscillator) return;
    this.oscillator.stop();
    this.oscillator.disconnect();
    this.oscillator = null;
  }

  disconnect(): void { this.node.disconnect(); }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopTestTone();
    this.node.port.postMessage({ type: "dispose" });
    this.node.disconnect();
  }
}
