import { describe, expect, it } from 'vitest';
import { computeStats } from './stats';

const E = (...pairs: number[]) => new Uint32Array(pairs);

describe('computeStats', () => {
  it('path graph', () => {
    const s = computeStats(5, E(0, 1, 1, 2, 2, 3, 3, 4));
    expect(s.m).toBe(4);
    expect(s.diameter).toBe(4);
    expect(s.components).toBe(1);
    expect(s.minDegree).toBe(1);
    expect(s.maxDegree).toBe(2);
    expect(s.averageDegree).toBeCloseTo(1.6);
    expect(s.density).toBeCloseTo(0.4);
    expect(s.triangles).toBe(0);
  });

  it('complete graph K4', () => {
    const s = computeStats(4, E(0, 1, 0, 2, 0, 3, 1, 2, 1, 3, 2, 3));
    expect(s.triangles).toBe(4);
    expect(s.clustering).toBeCloseTo(1);
    expect(s.averageLocalClustering).toBeCloseTo(1);
    expect(s.density).toBeCloseTo(1);
    expect(s.diameter).toBe(1);
  });

  it('disconnected graph uses the largest component for the diameter', () => {
    // triangle + path of length 3 + isolated node
    const s = computeStats(8, E(0, 1, 1, 2, 2, 0, 3, 4, 4, 5, 5, 6));
    expect(s.components).toBe(3);
    expect(s.largestComponent).toBe(4);
    expect(s.isolatedNodes).toBe(1);
    expect(s.diameter).toBe(3);
    expect(s.triangles).toBe(1);
    expect(s.degreeHistogram).toEqual([[0, 1], [1, 2], [2, 5]]);
  });

  it('empty graph', () => {
    const s = computeStats(0, E());
    expect(s).toMatchObject({ n: 0, m: 0, diameter: 0, components: 0, density: 0 });
  });
});
