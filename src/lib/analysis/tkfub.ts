// TK-FUB: Takes & Kosters bounding diameters (interchange selection) plus an
// iFUB-style early stop around the lowest-eccentricity vertex BFSed so far.
// Assumes an undirected, CONNECTED graph in CSR form (see stats.ts, which
// runs it on the largest connected component only).
import { bfs } from './bfs';
import type { CSR } from './csr';

export function tkfubDiameter(graph: CSR): { diameter: number; bfsCount: number } {
  const n = graph.offsets.length - 1;
  if (n === 0) return { diameter: 0, bfsCount: 0 };

  const lower = new Int32Array(n);
  const upper = new Int32Array(n).fill(n);
  const candidate = new Uint8Array(n).fill(1);
  let candidates = n;
  const dist = new Int32Array(n);
  const queue = new Int32Array(n);

  // iFUB center: dist_count[d] = live candidates at center-distance d.
  let centerEcc = Infinity;
  let centerDist = new Int32Array(0);
  let distCount = new Int32Array(0);
  // Highest non-empty bucket; only decreases, so the walk is amortized O(1).
  let maxDist = 0;

  let maxLower = 0;
  let bfsCount = 0;
  let high = false;
  let maxUpperNode = -1;
  let minLowerNode = -1;

  let cur = 0;
  for (let i = 1; i < n; i++) {
    if (graph.offsets[i + 1] - graph.offsets[i] > graph.offsets[cur + 1] - graph.offsets[cur]) cur = i;
  }

  while (candidates > 0) {
    if (bfsCount > 0) {
      high = !high;
      cur = high ? maxUpperNode : minLowerNode;
    }
    bfsCount++;
    const ecc = bfs(graph, cur, dist, queue);

    maxLower = 0;
    let maxUpper = 0;
    for (let i = 0; i < n; i++) {
      const d = dist[i];
      lower[i] = Math.max(lower[i], d, ecc - d);
      upper[i] = Math.min(upper[i], ecc + d);
      maxLower = Math.max(maxLower, lower[i]);
      maxUpper = Math.max(maxUpper, upper[i]);
    }

    // Promote a more central vertex and rebuild its buckets over live candidates.
    if (ecc < centerEcc) {
      centerEcc = ecc;
      centerDist = dist.slice();
      distCount = new Int32Array(ecc + 1);
      for (let i = 0; i < n; i++) if (candidate[i]) distCount[dist[i]]++;
      maxDist = ecc;
    }

    // Settle vertices and pick the interchange candidates in one pass.
    maxUpperNode = -1;
    minLowerNode = -1;
    for (let i = 0; i < n; i++) {
      if (!candidate[i]) continue;
      if (lower[i] === upper[i] || (upper[i] <= maxLower && 2 * lower[i] >= maxUpper)) {
        candidate[i] = 0;
        candidates--;
        distCount[centerDist[i]]--;
        continue;
      }
      const deg = graph.offsets[i + 1] - graph.offsets[i];
      if (
        minLowerNode === -1 ||
        lower[i] < lower[minLowerNode] ||
        (lower[i] === lower[minLowerNode] && deg > graph.offsets[minLowerNode + 1] - graph.offsets[minLowerNode])
      )
        minLowerNode = i;
      if (
        maxUpperNode === -1 ||
        upper[i] > upper[maxUpperNode] ||
        (upper[i] === upper[maxUpperNode] && deg > graph.offsets[maxUpperNode + 1] - graph.offsets[maxUpperNode])
      )
        maxUpperNode = i;
    }

    // iFUB stop: no unsettled vertex is far enough from the center to beat maxLower.
    while (maxDist > 0 && distCount[maxDist] === 0) maxDist--;
    if (maxLower >= 2 * maxDist) break;
  }

  return { diameter: maxLower, bfsCount };
}