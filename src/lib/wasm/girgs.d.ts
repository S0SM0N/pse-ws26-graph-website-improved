// TypeScript bindings for emscripten-generated code.  Automatically generated at compile time.
interface WasmModule {
}

interface EmbindModule {
  generateGIRGWithGirgs(_0: number, _1: number, _2: number, _3: number, _4: number, _5: number, _6: number, _7: number): any;
  generateHRGWithGirgs(_0: number, _1: number, _2: number, _3: number, _4: boolean, _5: number, _6: number, _7: number): any;
}

export type MainModule = WasmModule & EmbindModule;
export default function MainModuleFactory (options?: unknown): Promise<MainModule>;
