/// <reference lib="webworker" />
/**
 * All CPU-heavy work (WASM generators, embeddings, property computation, file
 * parsing) runs here so the UI stays responsive even for million-edge graphs.
 */
import { generateRGG } from '../generators/rgg';
import { embedGraph, generateGIRG, generateHRG } from '../generators/wasm';
import { computeStats } from '../analysis/stats';
import { parseEdgeList } from '../io/edgeList';
import type { WorkerRequest, WorkerResponse } from './protocol';
import type { GenerateResult, GraphData } from '../types';

declare const self: DedicatedWorkerGlobalScope;

async function generate(req: Extract<WorkerRequest, { type: 'generate' }>['req']): Promise<GenerateResult> {
  const p = req.params as Record<string, number & boolean>;
  const t0 = performance.now();
  let data: GraphData;
  let dimension: number;
  let torus = false;
  let hyperbolic = false;
  switch (req.model) {
    case 'RGG':
      data = generateRGG({ n: p.n, dimension: p.dimension, radius: p.radius, torus: p.torus, seed: p.seed });
      dimension = p.dimension;
      torus = p.torus;
      break;
    case 'GIRG':
      data = await generateGIRG({
        n: p.n, dimension: p.dimension, ple: p.ple, alpha: p.alpha, deg: p.deg,
        weightSeed: p.weightSeed, positionSeed: p.positionSeed, samplingSeed: p.samplingSeed,
      });
      dimension = p.dimension;
      torus = true;
      break;
    case 'HRG':
      data = await generateHRG({
        n: p.n, alpha: p.alpha, temperature: p.temperature, deg: p.deg, nkr: p.nkr,
        radiiSeed: p.radiiSeed, anglesSeed: p.anglesSeed, samplingSeed: p.samplingSeed,
      });
      dimension = 2;
      hyperbolic = true;
      break;
  }
  return { data, dimension, torus, hyperbolic, generationMs: performance.now() - t0 };
}

function transferablesOf(value: unknown): Transferable[] {
  const out: Transferable[] = [];
  const visit = (v: unknown) => {
    if (ArrayBuffer.isView(v)) out.push(v.buffer as ArrayBuffer);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  visit(value);
  return [...new Set(out)];
}

self.onmessage = async (event: MessageEvent<WorkerRequest & { id: number }>) => {
  const { id, ...msg } = event.data;
  try {
    let result: unknown;
    switch (msg.type) {
      case 'generate':
        result = await generate(msg.req);
        break;
      case 'embed':
        result = await embedGraph(msg.n, msg.edges, msg.dimension);
        break;
      case 'stats':
        result = computeStats(msg.n, msg.edges);
        break;
      case 'parseEdgeList':
        result = parseEdgeList(msg.text);
        break;
    }
    const response: WorkerResponse = { id, ok: true, result };
    self.postMessage(response, transferablesOf(result));
  } catch (e) {
    const response: WorkerResponse = { id, ok: false, error: e instanceof Error ? e.message : String(e) };
    self.postMessage(response);
  }
};
