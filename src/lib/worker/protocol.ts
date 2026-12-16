import type { GenerateRequest, GenerateResult, GraphStats } from '../types';
import type { ParsedEdgeList } from '../io/edgeList';

export type WorkerRequest =
  | { type: 'generate'; req: GenerateRequest }
  | { type: 'embed'; n: number; edges: Uint32Array; dimension: 2 | 3 }
  | { type: 'stats'; n: number; edges: Uint32Array }
  | { type: 'parseEdgeList'; text: string };

export interface WorkerResultMap {
  generate: GenerateResult;
  embed: Float32Array;
  stats: GraphStats;
  parseEdgeList: ParsedEdgeList;
}

export type WorkerResponse =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string };
