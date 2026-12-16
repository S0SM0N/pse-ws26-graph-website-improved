import type { CSR } from './csr';

/**
 * Breadth-first search from `src`. Fills `dist` (−1 = unreachable) and returns
 * the eccentricity of `src` within its component. `queue` must have length ≥ n.
 */
export function bfs(g: CSR, src: number, dist: Int32Array, queue: Int32Array): number {
  const { offsets, targets } = g;
  dist.fill(-1);
  let head = 0;
  let tail = 0;
  queue[tail++] = src;
  dist[src] = 0;
  let ecc = 0;
  while (head < tail) {
    const v = queue[head++];
    ecc = dist[v];
    for (let e = offsets[v], end = offsets[v + 1]; e < end; e++) {
      const w = targets[e];
      if (dist[w] === -1) {
        dist[w] = ecc + 1;
        queue[tail++] = w;
      }
    }
  }
  return ecc;
}
