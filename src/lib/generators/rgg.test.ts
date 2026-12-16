import { describe, expect, it } from 'vitest';
import { generateRGG } from './rgg';

function bruteForce(pos: Float32Array, d: number, r: number, torus: boolean): Set<string> {
  const n = pos.length / d;
  const out = new Set<string>();
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      for (let a = 0; a < d; a++) {
        let x = Math.abs(pos[i * d + a] - pos[j * d + a]);
        if (torus && x > 0.5) x = 1 - x;
        s += x * x;
      }
      if (s < r * r) out.add(`${i}-${j}`);
    }
  return out;
}

describe('generateRGG', () => {
  for (const d of [1, 2, 3])
    for (const torus of [false, true])
      for (const radius of [0.05, 0.2, 0.6])
        it(`matches brute force (d=${d}, torus=${torus}, r=${radius})`, () => {
          const g = generateRGG({ n: 300, dimension: d, radius, torus, seed: 7 });
          const got = new Set<string>();
          for (let i = 0; i < g.edges.length; i += 2) {
            const [u, v] = [g.edges[i], g.edges[i + 1]];
            expect(u).toBeLessThan(v);
            got.add(`${u}-${v}`);
          }
          expect(got.size).toBe(g.edges.length / 2); // no duplicates
          expect(got).toEqual(bruteForce(g.positions, d, radius, torus));
        });

  it('is deterministic for a fixed seed', () => {
    const a = generateRGG({ n: 500, dimension: 2, radius: 0.05, torus: true, seed: 1 });
    const b = generateRGG({ n: 500, dimension: 2, radius: 0.05, torus: true, seed: 1 });
    expect(a.edges).toEqual(b.edges);
    expect(a.positions).toEqual(b.positions);
  });
});
