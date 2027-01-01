import workletSource from "./T_EngineWorklet.js?raw";
import wasmUrl from "./t_engine_wasm_bg.wasm?url";

export interface TEngineProcessorSpec {
  kind: "gain" | "lowPass" | "highPass" | "softClip" | "delay" | number;
  valueA?: number; valueB?: number; gain?: number; cutoffHz?: number; drive?: number;
  feedback?: number; wet?: number; frames?: number; delayFrames?: number;
}
export interface TEngineLayerSpec {
  id: number; busId: number; gain?: number; pan?: number; muted?: boolean;
  processors?: TEngineProcessorSpec[];
}
export interface TEngineBusSpec { id: number; parentId?: number | null; processors?: TEngineProcessorSpec[]; }
export interface TEngineSendSpec { layerId: number; busId: number; level: number; }
export interface TEngineGraphSpec {
  layers: TEngineLayerSpec[]; buses: TEngineBusSpec[]; sends?: TEngineSendSpec[];
}
export interface WasmAudioWorkletAdapterOptions { context?: AudioContext; graph?: TEngineGraphSpec; }
export class WasmAudioWorkletAdapter {
  readonly context: AudioContext;
  readonly node: AudioWorkletNode;
  readonly graph: TEngineGraphSpec;
  private disposed=false;
  private sources = new Map<number, AudioNode>();
  private requestId=0;
  private pending = new Map<number,(status:number)=>void>();
  private readyPromise: Promise<void>;
  private resolveReady!: ()=>void;
  private rejectReady!: (error:Error)=>void;

  private constructor(context:AudioContext,node:AudioWorkletNode,graph:TEngineGraphSpec) {
    this.context=context; this.node=node; this.graph=graph;
    this.readyPromise=new Promise((resolve,reject)=>{this.resolveReady=resolve;this.rejectReady=reject;});
    node.port.onmessage=(event)=>{
      const message=event.data||{};
      if(message.type==="ready") this.resolveReady();
      if(message.type==="error") this.rejectReady(new Error(message.message));
      if(message.type==="automation-result") {
        const resolve=this.pending.get(message.requestId);
        if(resolve){this.pending.delete(message.requestId);resolve(message.status);}
      }
    };
  }
  static async create(options:WasmAudioWorkletAdapterOptions={}):Promise<WasmAudioWorkletAdapter>{
    const context=options.context??new AudioContext();
    if(!context.audioWorklet) throw new Error("AudioWorklet is not supported in this browser.");
    const graph=options.graph??{layers:[{id:1,busId:0}],buses:[{id:0}]};
    if(!graph.layers.length||graph.layers.length>64) throw new RangeError("Graph must contain 1–64 layers.");
    const blobUrl=URL.createObjectURL(new Blob([workletSource],{type:"text/javascript"}));
    try{await context.audioWorklet.addModule(blobUrl);}finally{URL.revokeObjectURL(blobUrl);}
    const wasmResponse=await fetch(wasmUrl);
    if(!wasmResponse.ok) throw new Error("Unable to load embedded T_Engine WASM: "+wasmResponse.status);
    const wasmBytes=await wasmResponse.arrayBuffer();
    const node=new AudioWorkletNode(context,"t-engine-wasm",{
      numberOfInputs:graph.layers.length,numberOfOutputs:1,outputChannelCount:[2],
      processorOptions:{wasmBytes,graph}
    });
    const adapter=new WasmAudioWorkletAdapter(context,node,graph);
    await adapter.readyPromise;
    return adapter;
  }
  connect(destination:AudioNode=this.context.destination):void{
    if(this.disposed) throw new Error("Adapter has been disposed.");
    this.node.connect(destination);
  }
  connectLayer(layerId:number,source:AudioNode,output=0):void{
    if(this.disposed) throw new Error("Adapter has been disposed.");
    const index=this.graph.layers.findIndex(layer=>layer.id===layerId);
    if(index<0) throw new RangeError("Unknown T_Engine layer "+layerId);
    source.connect(this.node,output,index);
    this.sources.set(layerId,source);
  }
  createLayerInput(layerId:number):GainNode{
    const input=this.context.createGain();
    this.connectLayer(layerId,input);
    return input;
  }
  async startTestTone(frequencyHz=220,layerId=this.graph.layers[0].id):Promise<void>{
    if(this.disposed) throw new Error("Adapter has been disposed.");
    if(!Number.isFinite(frequencyHz)||frequencyHz<20||frequencyHz>20000) throw new RangeError("Test tone frequency must be in [20, 20000] Hz.");
    await this.context.resume();
    this.connect();
    if(this.sources.has(layerId)) return;
    const oscillator=this.context.createOscillator(); oscillator.type="sine"; oscillator.frequency.value=frequencyHz;
    this.connectLayer(layerId,oscillator); oscillator.start();
    this.sources.set(layerId,oscillator);
  }
  private async automation(layerId:number,target:number,curve:number,startFrame:number,endFrame:number,startValue:number,endValue:number):Promise<void>{
    await this.readyPromise;
    const requestId=++this.requestId;
    const result=new Promise<number>(resolve=>this.pending.set(requestId,resolve));
    this.node.port.postMessage({type:"schedule",requestId,layerId,target,curve,startFrame,endFrame,startValue,endValue});
    const status=await result;
    if(status!==0) throw new Error("T_Engine rejected automation (status "+status+").");
  }
  scheduleLayerGain(layerId:number,startSeconds:number,endSeconds:number,startValue:number,endValue:number,curve:"step"|"linear"|"exponential"="linear"):Promise<void>{
    return this.automation(layerId,0,{step:0,linear:1,exponential:2}[curve],
      Math.round(startSeconds*this.context.sampleRate),Math.round(endSeconds*this.context.sampleRate),startValue,endValue);
  }
  scheduleLayerPan(layerId:number,startSeconds:number,endSeconds:number,startValue:number,endValue:number,curve:"step"|"linear"|"exponential"="linear"):Promise<void>{
    return this.automation(layerId,1,{step:0,linear:1,exponential:2}[curve],
      Math.round(startSeconds*this.context.sampleRate),Math.round(endSeconds*this.context.sampleRate),startValue,endValue);
  }
  disconnect():void{this.node.disconnect();}
  dispose():void{
    if(this.disposed)return;this.disposed=true;
    for(const source of this.sources.values()){try{(source as AudioScheduledSourceNode).stop?.();}catch{} source.disconnect();}
    this.sources.clear();this.node.port.postMessage({type:"dispose"});this.node.disconnect();
    for(const resolve of this.pending.values())resolve(-1);this.pending.clear();
  }
}
