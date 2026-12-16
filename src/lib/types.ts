/** Graph models that ICEBERG can generate or import. */
export type GraphModel = 'RGG' | 'GIRG' | 'HRG' | 'IMPORT';

/** A flat parameter record as entered in the form (numbers / booleans only). */
export type ParamValues = Record<string, number | boolean>;

/**
 * Heavy graph payload. Stored in IndexedDB separately from the metadata so the
 * reactive UI state stays small even for graphs with millions of edges.
 */
export interface GraphData {
  /** Node coordinates, flattened: `n * dimension` entries. */
  positions: Float32Array;
  /** Undirected edges, flattened: `[u0, v0, u1, v1, ...]`. Each edge appears once. */
  edges: Uint32Array;
  /** GIRG node weights (optional). */
  weights?: Float32Array;
}

/** Structural properties computed once (in the worker) after a graph is created. */
export interface GraphStats {
  n: number;
  m: number;
  minDegree: number;
  maxDegree: number;
  averageDegree: number;
  density: number;
  isolatedNodes: number;
  components: number;
  largestComponent: number;
  triangles: number;
  /** Global clustering coefficient (transitivity): 3 * triangles / connected triples. */
  clustering: number;
  /** Average local clustering coefficient (nodes with degree < 2 count as 0). */
  averageLocalClustering: number;
  /** Exact diameter of the largest connected component. */
  diameter: number;
  /** Degree histogram as `[degree, count]` pairs sorted by degree. */
  degreeHistogram: [number, number][];
  computeMs: number;
}

/** Lightweight, serialisable description of a generated graph. */
export interface GraphMeta {
  id: string;
  label: string;
  model: GraphModel;
  params: ParamValues;
  /** Number of nodes. */
  n: number;
  /** Number of (undirected) edges. */
  m: number;
  /** Dimension of `positions` in GraphData. */
  dimension: number;
  /** Whether positions live on a torus `[0,1)^d` (edges may wrap around). */
  torus: boolean;
  /** Whether positions are a hyperbolic disk projection (draw boundary circle). */
  hyperbolic: boolean;
  createdAt: number;
  generationMs: number;
  stats: GraphStats | null;
  statsError?: string;
  /** Identity of the parameter combination this graph was generated for (see spec.ts). */
  specKey?: string;
  /** Label was generated automatically (and may be updated when the spec changes). */
  autoLabel?: boolean;
}

export interface Dataset {
  id: string;
  name: string;
  createdAt: number;
  graphs: GraphMeta[];
  /**
   * Last applied generation spec per model (JSON form, see `specToJSON`).
   * The generated graphs of that model are exactly the expansion of this spec.
   */
  specs?: Partial<Record<Exclude<GraphModel, 'IMPORT'>, unknown>>;
}

/** A fully resolved generation request (seeds already fixed). */
export interface GenerateRequest {
  model: Exclude<GraphModel, 'IMPORT'>;
  params: ParamValues;
}

export interface GenerateResult {
  data: GraphData;
  dimension: number;
  torus: boolean;
  hyperbolic: boolean;
  generationMs: number;
}
