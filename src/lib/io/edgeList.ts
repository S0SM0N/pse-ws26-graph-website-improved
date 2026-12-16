import { GrowableUint32Array } from '../util/growable';

export interface ParsedEdgeList {
  n: number;
  edges: Uint32Array;
  /** Original node identifiers, indexed by the new dense id. */
  originalIds: string[];
  removedSelfLoops: number;
  removedDuplicates: number;
  skippedLines: number;
}

/**
 * Parses a whitespace / comma separated edge list.
 *
 * - Lines starting with `#`, `%` or `//` are comments (SNAP, KONECT, MatrixMarket).
 * - For MatrixMarket files (`%%MatrixMarket` header) the size line is skipped.
 * - Node ids may be arbitrary tokens; they are mapped to dense ids `0..n-1`.
 *   Purely numeric ids keep their numeric order, so `1..n` simply becomes `0..n-1`.
 * - Self-loops and duplicate (undirected) edges are removed.
 */
export function parseEdgeList(text: string): ParsedEdgeList {
  const lines = text.split(/\r?\n/);
  const isMatrixMarket = lines[0]?.startsWith('%%MatrixMarket') ?? false;
  let sizeLineSkipped = !isMatrixMarket;

  const rawPairs: string[] = [];
  let skippedLines = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('%') || line.startsWith('//')) continue;
    if (!sizeLineSkipped) {
      sizeLineSkipped = true;
      continue;
    }
    const parts = line.split(/[\s,;]+/);
    if (parts.length < 2) {
      skippedLines++;
      continue;
    }
    rawPairs.push(parts[0], parts[1]);
  }

  // Dense id mapping. Numeric ids are sorted numerically so the mapping is predictable.
  const unique = [...new Set(rawPairs)];
  const allNumeric = unique.every((t) => /^-?\d+$/.test(t));
  if (allNumeric) unique.sort((a, b) => Number(a) - Number(b));
  const idOf = new Map<string, number>();
  unique.forEach((t, i) => idOf.set(t, i));

  const seen = new Set<number>();
  const n = unique.length;
  const edges = new GrowableUint32Array(rawPairs.length);
  let removedSelfLoops = 0;
  let removedDuplicates = 0;
  for (let i = 0; i < rawPairs.length; i += 2) {
    let u = idOf.get(rawPairs[i])!;
    let v = idOf.get(rawPairs[i + 1])!;
    if (u === v) {
      removedSelfLoops++;
      continue;
    }
    if (u > v) [u, v] = [v, u];
    const key = u * n + v; // exact for n < 2^26
    if (seen.has(key)) {
      removedDuplicates++;
      continue;
    }
    seen.add(key);
    edges.push2(u, v);
  }

  return { n, edges: edges.toArray(), originalIds: unique, removedSelfLoops, removedDuplicates, skippedLines };
}

/** Serialises a graph as an edge list with a descriptive comment header. */
export function toEdgeListText(n: number, edges: Uint32Array, header: string[] = []): string {
  const out: string[] = header.map((h) => `# ${h}`);
  out.push(`# nodes: ${n}`, `# edges: ${edges.length / 2}`);
  for (let i = 0; i < edges.length; i += 2) out.push(`${edges[i]} ${edges[i + 1]}`);
  return out.join('\n') + '\n';
}
