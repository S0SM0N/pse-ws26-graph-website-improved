import { buildCSR, type CSR } from './csr';
import { tkfubDiameter } from './tkfub';
import type { GraphStats } from '../types';

/** Labels connected components. Returns the label array and the size of each component. */
export function connectedComponents(g: CSR): { label: Int32Array; sizes: number[] } {
  const n = g.offsets.length - 1;
  const label = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  const sizes: number[] = [];
  for (let s = 0; s < n; s++) {
    if (label[s] !== -1) continue;
    const c = sizes.length;
    let top = 0;
    let size = 0;
    stack[top++] = s;
    label[s] = c;
    while (top > 0) {
      const v = stack[--top];
      size++;
      for (let e = g.offsets[v], end = g.offsets[v + 1]; e < end; e++) {
        const w = g.targets[e];
        if (label[w] === -1) {
          label[w] = c;
          stack[top++] = w;
        }
      }
    }
    sizes.push(size);
  }
  return { label, sizes };
}

/** Induced subgraph on all nodes with `label[v] === component`, with ids remapped to 0..k-1. */
export function componentSubgraph(g: CSR, label: Int32Array, component: number): CSR {
  const n = g.offsets.length - 1;
  const newId = new Int32Array(n).fill(-1);
  let k = 0;
  for (let v = 0; v < n; v++) if (label[v] === component) newId[v] = k++;
  const offsets = new Uint32Array(k + 1);
  let total = 0;
  for (let v = 0; v < n; v++) {
    if (newId[v] < 0) continue;
    total += g.offsets[v + 1] - g.offsets[v];
    offsets[newId[v] + 1] = total;
  }
  const targets = new Uint32Array(total);
  let p = 0;
  for (let v = 0; v < n; v++) {
    if (newId[v] < 0) continue;
    for (let e = g.offsets[v], end = g.offsets[v + 1]; e < end; e++) targets[p++] = newId[g.targets[e]];
  }
  return { offsets, targets };
}

/**
 * Counts triangles with the "forward" algorithm (edges oriented from lower to
 * higher degree rank) in O(m^1.5). Also returns per-node triangle counts.
 */
export function countTriangles(g: CSR): { total: number; perNode: Uint32Array } {
  const n = g.offsets.length - 1;
  const deg = (v: number) => g.offsets[v + 1] - g.offsets[v];
  const rank = new Uint32Array(n);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => deg(a) - deg(b) || a - b);
  order.forEach((v, i) => (rank[v] = i));

  // Oriented adjacency: only neighbours with higher rank.
  const outOff = new Uint32Array(n + 1);
  for (let v = 0; v < n; v++) {
    let c = 0;
    for (let e = g.offsets[v]; e < g.offsets[v + 1]; e++) if (rank[g.targets[e]] > rank[v]) c++;
    outOff[v + 1] = outOff[v] + c;
  }
  const out = new Uint32Array(outOff[n]);
  for (let v = 0, p = 0; v < n; v++) {
    for (let e = g.offsets[v]; e < g.offsets[v + 1]; e++) if (rank[g.targets[e]] > rank[v]) out[p++] = g.targets[e];
  }

  const perNode = new Uint32Array(n);
  const mark = new Int32Array(n).fill(-1);
  let total = 0;
  for (let u = 0; u < n; u++) {
    for (let e = outOff[u]; e < outOff[u + 1]; e++) mark[out[e]] = u;
    for (let e = outOff[u]; e < outOff[u + 1]; e++) {
      const v = out[e];
      for (let f = outOff[v]; f < outOff[v + 1]; f++) {
        const w = out[f];
        if (mark[w] === u) {
          total++;
          perNode[u]++;
          perNode[v]++;
          perNode[w]++;
        }
      }
    }
  }
  return { total, perNode };
}

/** Computes all structural properties shown in the table / plots. */
export function computeStats(n: number, edges: Uint32Array): GraphStats {
  const start = performance.now();
  const g = buildCSR(n, edges);
  const m = g.targets.length / 2;

  let minDegree = n > 0 ? Infinity : 0;
  let maxDegree = 0;
  let isolatedNodes = 0;
  let triples = 0;
  const histogram = new Map<number, number>();
  for (let v = 0; v < n; v++) {
    const d = g.offsets[v + 1] - g.offsets[v];
    if (d < minDegree) minDegree = d;
    if (d > maxDegree) maxDegree = d;
    if (d === 0) isolatedNodes++;
    triples += (d * (d - 1)) / 2;
    histogram.set(d, (histogram.get(d) ?? 0) + 1);
  }

  const { label, sizes } = connectedComponents(g);
  let largest = 0;
  for (let c = 1; c < sizes.length; c++) if (sizes[c] > sizes[largest]) largest = c;
  const largestComponent = sizes[largest] ?? 0;
  const diameter = largestComponent > 1 ? tkfubDiameter(componentSubgraph(g, label, largest)).diameter : 0;

  const { total: triangles, perNode } = countTriangles(g);
  let localSum = 0;
  for (let v = 0; v < n; v++) {
    const d = g.offsets[v + 1] - g.offsets[v];
    if (d >= 2) localSum += perNode[v] / ((d * (d - 1)) / 2);
  }

  return {
    n,
    m,
    minDegree,
    maxDegree,
    averageDegree: n > 0 ? (2 * m) / n : 0,
    density: n > 1 ? (2 * m) / (n * (n - 1)) : 0,
    isolatedNodes,
    components: sizes.length,
    largestComponent,
    triangles,
    clustering: triples > 0 ? (3 * triangles) / triples : 0,
    averageLocalClustering: n > 0 ? localSum / n : 0,
    diameter,
    degreeHistogram: [...histogram.entries()].sort((a, b) => a[0] - b[0]),
    computeMs: performance.now() - start,
  };
}
