import { describe, expect, it } from 'vitest';
import {
  comboKey, defaultSpec, expandSpec, rangeValues, specFromJSON, specToJSON, specsEqual, validateSpec, varyingKeys,
  type ModelSpec,
} from './spec';

describe('rangeValues', () => {
  it('linear', () => expect(rangeValues(0, 1, 5, 'lin')).toEqual([0, 0.25, 0.5, 0.75, 1]));
  it('logarithmic', () => expect(rangeValues(10, 10000, 4, 'log')).toEqual([10, 100, 1000, 10000]));
  it('hyperbolic = equally spaced in 1/x', () => {
    const v = rangeValues(1, 4, 4, 'hyp');
    expect(v.map((x) => +(1 / x).toFixed(6))).toEqual([1, 0.75, 0.5, 0.25]);
    expect(v[0]).toBe(1);
    expect(v[3]).toBe(4);
  });
  it('rounds and dedupes integers', () => expect(rangeValues(1, 4, 10, 'lin', true)).toEqual([1, 2, 3, 4]));
  it('single step yields the start value', () => expect(rangeValues(7, 9, 1, 'log')).toEqual([7]));
  it('supports descending ranges', () => expect(rangeValues(100, 1, 3, 'log')).toEqual([100, 10, 1]));
});

describe('spec expansion', () => {
  const spec = (): ModelSpec => {
    const s = defaultSpec('GIRG');
    s.params.n = { mode: 'range', from: 1000, to: 100000, steps: 3, scale: 'log' };
    s.params.dimension = { mode: 'range', from: 1, to: 3, steps: 3, scale: 'lin' };
    s.repetitions = 2;
    return s;
  };

  it('builds the cartesian product times repetitions', () => {
    const combos = expandSpec('GIRG', spec());
    expect(combos).toHaveLength(3 * 3 * 2);
    expect(new Set(combos.map((c) => c.key)).size).toBe(18);
    expect(combos.map((c) => c.values.n)).toContain(10000);
    expect(validateSpec('GIRG', spec())).toMatchObject({ errors: {}, global: null, combinations: 9 });
    expect(varyingKeys('GIRG', spec())).toEqual(['n', 'dimension']);
  });

  it('keys stay stable when unrelated ranges change', () => {
    const a = new Set(expandSpec('GIRG', spec()).map((c) => c.key));
    const s = spec();
    s.params.n = { mode: 'range', from: 1000, to: 1000000, steps: 4, scale: 'log' }; // adds 1e6, keeps the rest
    const b = expandSpec('GIRG', s).map((c) => c.key);
    expect(b.filter((k) => a.has(k))).toHaveLength(18);
    expect(b).toHaveLength(24);
  });

  it('random seeds are part of the key as a wildcard, fixed seeds by value', () => {
    const s = defaultSpec('RGG');
    const random = comboKey('RGG', { n: 10, dimension: 2, radius: 0.1, torus: true, seed: 5 }, new Set(['seed']), 0);
    const fixed = comboKey('RGG', { n: 10, dimension: 2, radius: 0.1, torus: true, seed: 5 }, new Set(), 0);
    expect(random).toContain('seed=*');
    expect(fixed).toContain('seed=5');
    expect(s.randomSeeds).toEqual(['seed']);
  });

  it('expands boolean "both"', () => {
    const s = defaultSpec('RGG');
    s.params.torus = { mode: 'both' };
    expect(expandSpec('RGG', s).map((c) => c.values.torus)).toEqual([false, true]);
  });

  it('reports invalid ranges and combinations', () => {
    const s = defaultSpec('GIRG');
    s.params.ple = { mode: 'range', from: 0, to: 3, steps: 3, scale: 'log' };
    expect(validateSpec('GIRG', s).errors.ple).toBeDefined();
    const t = defaultSpec('GIRG');
    t.params.n = { mode: 'range', from: 5, to: 50, steps: 2, scale: 'lin' };
    expect(validateSpec('GIRG', t).global).toMatch(/1 of 2 combinations are invalid/);
    const u = defaultSpec('GIRG');
    u.params.n = { mode: 'range', from: 1000, to: 2000, steps: 100, scale: 'lin' };
    u.repetitions = 30;
    expect(validateSpec('GIRG', u).global).toMatch(/limit/);
  });

  it('round-trips through JSON including Infinity', () => {
    const s = spec();
    const back = specFromJSON('GIRG', JSON.parse(JSON.stringify(specToJSON(s))));
    expect(back.params.alpha).toEqual({ mode: 'fixed', value: Infinity });
    expect(specsEqual(back, s)).toBe(true);
  });
});
