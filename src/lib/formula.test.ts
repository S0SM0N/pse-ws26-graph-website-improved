import { describe, expect, it } from 'vitest';
import { evaluate, parseFormula } from './formula';

const vars: Record<string, number> = { n: 100, m: 250, diam: 4 };
const calc = (s: string) => {
  const r = parseFormula(s, Object.keys(vars));
  if (!r.ok) throw new Error(r.error);
  return evaluate(r.formula, (k) => vars[k]);
};

describe('formula', () => {
  it('respects precedence and associativity', () => {
    expect(calc('1 + 2 * 3')).toBe(7);
    expect(calc('(1 + 2) * 3')).toBe(9);
    expect(calc('2^3^2')).toBe(512);
    expect(calc('-2^2')).toBe(-4);
    expect(calc('10 - 4 - 3')).toBe(3);
  });
  it('uses symbols, functions and constants', () => {
    expect(calc('2*m/n')).toBe(5);
    expect(calc('log(n)')).toBe(2);
    expect(calc('sqrt(diam) + pi - pi')).toBe(2);
    expect(calc('1e3 / n')).toBe(10);
  });
  it('reports errors with positions', () => {
    expect(parseFormula('n +', ['n'])).toMatchObject({ ok: false });
    expect(parseFormula('foo * 2', ['n'])).toMatchObject({ ok: false, position: 0 });
    expect(parseFormula('(n', ['n'])).toMatchObject({ ok: false });
    expect(parseFormula('1,5', [])).toMatchObject({ ok: false, position: 1 });
    expect(parseFormula('bar(2)', [])).toMatchObject({ ok: false });
  });
  it('collects referenced symbols', () => {
    const r = parseFormula('m / n + m', ['n', 'm']);
    expect(r.ok && r.symbols.sort()).toEqual(['m', 'n']);
  });
});
