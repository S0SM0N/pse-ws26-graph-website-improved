/**
 * Thin typed wrappers around the Emscripten modules. They are only imported by
 * the worker, so the (potentially long running) C++ code never blocks the UI.
 *
 * The JS signatures match the prebuilt modules in `src/lib/wasm`
 * (see `wasm/wrapper/bindings.cpp` and `wasm/wrapper/wembed_wrapper.cpp`).
 */
import createGirgsModule from '../wasm/girgs.js';
import createWEmbedModule, { type MainModule as WEmbedModule } from '../wasm/wembed.js';
import type { GraphData } from '../types';

interface GirgsModule {
  generateGIRGWithGirgs(
    n: number, dim: number, ple: number, alpha: number, deg: number,
    weightSeed: number, positionSeed: number, samplingSeed: number,
  ): { positions: Float32Array; edges: Uint32Array; weights: Float32Array };
  generateHRGWithGirgs(
    n: number, temperature: number, alpha: number, deg: number, nkr: boolean,
    radiiSeed: number, anglesSeed: number, samplingSeed: number,
  ): { edges: Uint32Array; angles: Float32Array; radii: Float32Array };
}

let girgsPromise: Promise<GirgsModule> | null = null;
let wembedPromise: Promise<WEmbedModule> | null = null;

const girgs = () => (girgsPromise ??= createGirgsModule() as unknown as Promise<GirgsModule>);
const wembed = () => (wembedPromise ??= createWEmbedModule());

export interface GIRGParams {
  n: number; dimension: number; ple: number; alpha: number; deg: number;
  weightSeed: number; positionSeed: number; samplingSeed: number;
}

export async function generateGIRG(p: GIRGParams): Promise<GraphData> {
  const mod = await girgs();
  const g = mod.generateGIRGWithGirgs(
    p.n, p.dimension, p.ple, p.alpha, p.deg, p.weightSeed, p.positionSeed, p.samplingSeed,
  );
  return { positions: g.positions, edges: g.edges, weights: g.weights };
}

export interface HRGParams {
  n: number; alpha: number; temperature: number; deg: number; nkr: boolean;
  radiiSeed: number; anglesSeed: number; samplingSeed: number;
}

export async function generateHRG(p: HRGParams): Promise<GraphData> {
  const mod = await girgs();
  const g = mod.generateHRGWithGirgs(
    p.n, p.temperature, p.alpha, p.deg, p.nkr, p.radiiSeed, p.anglesSeed, p.samplingSeed,
  );
  return { positions: polarToDisk(g.angles, g.radii), edges: g.edges };
}

/**
 * Maps hyperbolic polar coordinates to the unit disk (native representation):
 * a node with radius r is drawn at distance r / R from the centre, where R is
 * the disk radius (estimated as the largest sampled radius).
 */
export function polarToDisk(angles: Float32Array, radii: Float32Array): Float32Array {
  const n = radii.length;
  let maxR = 0;
  for (let i = 0; i < n; i++) if (radii[i] > maxR) maxR = radii[i];
  const scale = maxR > 0 ? 1 / maxR : 1;
  const out = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const r = radii[i] * scale;
    out[2 * i] = r * Math.cos(angles[i]);
    out[2 * i + 1] = r * Math.sin(angles[i]);
  }
  return out;
}

/** Computes a 2D/3D force-free embedding for an arbitrary graph using WEmbed. */
export async function embedGraph(n: number, edges: Uint32Array, dimension: 2 | 3): Promise<Float32Array> {
  const mod = await wembed();
  const vec = new mod.VectorInt();
  try {
    for (let i = 0; i < edges.length; i++) vec.push_back(edges[i]);
    mod.computeEmbedding(n, vec, dimension);
    // The C++ side returns a view on a static buffer – copy before the next call overwrites it.
    return new Float32Array(mod.getPositions() as Float32Array);
  } finally {
    vec.delete();
  }
}
