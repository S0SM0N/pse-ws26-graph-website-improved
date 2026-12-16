import { mulberry32 } from '../random';
import { GrowableUint32Array } from '../util/growable';
import type { GraphData } from '../types';

export interface RGGParams {
  n: number;
  dimension: number;
  radius: number;
  torus: boolean;
  seed: number;
}

/**
 * Generates a random geometric graph in `[0,1)^d`.
 *
 * Uses a uniform grid with cell side ≥ r so that only the 3^d neighbouring
 * cells have to be inspected: expected time O(n + m) instead of the O(n²)
 * all-pairs check. Every undirected edge is emitted exactly once.
 */
export function generateRGG({ n, dimension: d, radius: r, torus, seed }: RGGParams): GraphData {
  if (d < 1 || d > 3) throw new Error('RGG dimension must be between 1 and 3');
  const rand = mulberry32(seed);
  const positions = new Float32Array(n * d);
  for (let i = 0; i < positions.length; i++) positions[i] = rand();

  const r2 = r * r;
  const edges = new GrowableUint32Array(Math.max(16, Math.round(n * 8)));

  const dist2 = (i: number, j: number): number => {
    let s = 0;
    for (let a = 0; a < d; a++) {
      let delta = Math.abs(positions[i * d + a] - positions[j * d + a]);
      if (torus && delta > 0.5) delta = 1 - delta;
      s += delta * delta;
    }
    return s;
  };

  const k = Math.max(1, Math.floor(1 / r)); // cells per axis, side 1/k >= r

  if (k < 3) {
    // Radius so large that neighbouring cells would overlap after wrapping: brute force.
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) if (dist2(i, j) < r2) edges.push2(i, j);
    }
    return { positions, edges: edges.toArray() };
  }

  // Counting sort of nodes into cells.
  const cellCount = k ** d;
  const cellOf = new Uint32Array(n);
  const cellStart = new Uint32Array(cellCount + 1);
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let a = d - 1; a >= 0; a--) c = c * k + Math.min(k - 1, Math.floor(positions[i * d + a] * k));
    cellOf[i] = c;
    cellStart[c + 1]++;
  }
  for (let c = 0; c < cellCount; c++) cellStart[c + 1] += cellStart[c];
  const cursor = cellStart.slice(0, cellCount);
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[cursor[cellOf[i]]++] = i;

  // All neighbour offsets in {-1,0,1}^d.
  const offsets: number[][] = [];
  for (let o = 0; o < 3 ** d; o++) {
    const off: number[] = [];
    let x = o;
    for (let a = 0; a < d; a++) {
      off.push((x % 3) - 1);
      x = Math.floor(x / 3);
    }
    offsets.push(off);
  }

  const coord = new Int32Array(d);
  for (let i = 0; i < n; i++) {
    let c = cellOf[i];
    for (let a = 0; a < d; a++) {
      coord[a] = c % k;
      c = Math.floor(c / k);
    }
    for (const off of offsets) {
      let neighbour = 0;
      let valid = true;
      for (let a = d - 1; a >= 0; a--) {
        let x = coord[a] + off[a];
        if (x < 0 || x >= k) {
          if (!torus) {
            valid = false;
            break;
          }
          x = (x + k) % k;
        }
        neighbour = neighbour * k + x;
      }
      if (!valid) continue;
      for (let p = cellStart[neighbour], end = cellStart[neighbour + 1]; p < end; p++) {
        const j = order[p];
        if (j > i && dist2(i, j) < r2) edges.push2(i, j);
      }
    }
  }
  return { positions, edges: edges.toArray() };
}
