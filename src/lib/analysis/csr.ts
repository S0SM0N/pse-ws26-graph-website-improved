/** Compressed sparse row adjacency of an undirected graph. */
export interface CSR {
  /** `offsets[v] .. offsets[v+1]` indexes the neighbours of v in `targets`. Length n + 1. */
  offsets: Uint32Array;
  targets: Uint32Array;
}

/** Builds a symmetric CSR from a flat edge list. Self-loops are dropped. */
export function buildCSR(n: number, edges: Uint32Array): CSR {
  const m = edges.length >> 1;
  const offsets = new Uint32Array(n + 1);
  for (let i = 0; i < m; i++) {
    const u = edges[2 * i];
    const v = edges[2 * i + 1];
    if (u === v) continue;
    if (u >= n || v >= n) throw new Error(`Edge (${u}, ${v}) references a node ≥ n = ${n}`);
    offsets[u + 1]++;
    offsets[v + 1]++;
  }
  for (let i = 0; i < n; i++) offsets[i + 1] += offsets[i];

  const targets = new Uint32Array(offsets[n]);
  const pos = offsets.slice(0, n);
  for (let i = 0; i < m; i++) {
    const u = edges[2 * i];
    const v = edges[2 * i + 1];
    if (u === v) continue;
    targets[pos[u]++] = v;
    targets[pos[v]++] = u;
  }
  return { offsets, targets };
}

export const degree = (g: CSR, v: number): number => g.offsets[v + 1] - g.offsets[v];

/** Degree of every node computed directly from the edge list (self-loops ignored). */
export function degrees(n: number, edges: Uint32Array): Uint32Array {
  const deg = new Uint32Array(n);
  for (let i = 0; i < edges.length; i += 2) {
    if (edges[i] === edges[i + 1]) continue;
    deg[edges[i]]++;
    deg[edges[i + 1]]++;
  }
  return deg;
}
