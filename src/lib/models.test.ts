import { describe, expect, it } from 'vitest';
import { defaultParams, MODEL_IDS, resolveRequest, validateParams } from './models';

describe('models', () => {
  it('defaults are valid', () => {
    for (const id of MODEL_IDS) expect(validateParams(id, defaultParams(id))).toEqual({});
  });
  it('validates ranges and cross constraints', () => {
    const p = { ...defaultParams('GIRG'), ple: 2, n: 10, deg: 10, dimension: 1.5 };
    const errors = validateParams('GIRG', p);
    expect(Object.keys(errors).sort()).toEqual(['deg', 'dimension', 'ple']);
  });
  it('allows infinite alpha only where permitted', () => {
    expect(validateParams('GIRG', { ...defaultParams('GIRG'), alpha: Infinity })).toEqual({});
    expect(validateParams('HRG', { ...defaultParams('HRG'), alpha: Infinity }).alpha).toBeDefined();
  });
  it('replaces random seeds', () => {
    const req = resolveRequest('GIRG', defaultParams('GIRG'), new Set(['weightSeed']));
    expect(req.params.positionSeed).toBe(130);
    expect(Number.isInteger(req.params.weightSeed)).toBe(true);
  });
});
