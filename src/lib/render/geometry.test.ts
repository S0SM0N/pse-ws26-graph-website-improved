import { describe, expect, it } from 'vitest';
import { torusEdgeSegments, to3D } from './geometry';

describe('torusEdgeSegments', () => {
  it('keeps short edges unchanged', () => {
    const pos = to3D(new Float32Array([0.2, 0.2, 0.4, 0.3]), 2, 2, false);
    expect([...torusEdgeSegments(pos, new Uint32Array([0, 1]), 2)].map((x) => +x.toFixed(3))).toEqual([0.2, 0.2, 0, 0.4, 0.3, 0]);
  });
  it('splits a wrapping edge into two pieces clipped at the boundary', () => {
    // (0.9, 0.5) — (0.1, 0.5): wraps along x, crossing x = 1 / x = 0 at y = 0.5
    const pos = to3D(new Float32Array([0.9, 0.5, 0.1, 0.5]), 2, 2, false);
    const seg = [...torusEdgeSegments(pos, new Uint32Array([0, 1]), 2)].map((x) => +x.toFixed(3));
    expect(seg).toEqual([0.9, 0.5, 0, 1, 0.5, 0, 0, 0.5, 0, 0.1, 0.5, 0]);
  });
  it('clips correctly when wrapping towards the lower boundary in a diagonal direction', () => {
    // u = (0.05, 0.4), v = (0.85, 0.6): shortest way goes left, through x = 0
    const pos = to3D(new Float32Array([0.05, 0.4, 0.85, 0.6]), 2, 2, false);
    const seg = [...torusEdgeSegments(pos, new Uint32Array([0, 1]), 2)].map((x) => +x.toFixed(3));
    // direction from u to v-1 = (-0.2, 0.2); hits x = 0 after t = 0.25 → y = 0.45
    expect(seg.slice(0, 6)).toEqual([0.05, 0.4, 0, 0, 0.45, 0]);
    // from v towards u+1 = (1.05, 0.4): direction (0.2, -0.2); hits x = 1 after t = 0.75 → y = 0.45
    expect(seg.slice(6)).toEqual([1, 0.45, 0, 0.85, 0.6, 0]);
  });
});
