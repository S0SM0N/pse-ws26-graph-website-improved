import { describe, expect, it } from 'vitest';
import { parseEdgeList, toEdgeListText } from './edgeList';
import { parseParameterFile, toParameterFile } from './params';

describe('parseEdgeList', () => {
  it('maps 1-based ids, removes loops and duplicates, skips comments', () => {
    const r = parseEdgeList('# comment\n% other\n1 2\n2 3\n3 2\n4 4\n\n1\t3\n');
    expect(r.n).toBe(4);
    expect([...r.edges]).toEqual([0, 1, 1, 2, 0, 2]);
    expect(r.removedDuplicates).toBe(1);
    expect(r.removedSelfLoops).toBe(1);
  });
  it('keeps 0-based ids and supports string ids', () => {
    expect([...parseEdgeList('0 1\n1 2').edges]).toEqual([0, 1, 1, 2]);
    const s = parseEdgeList('alice,bob\nbob,carol');
    expect(s.n).toBe(3);
    expect(s.originalIds).toEqual(['alice', 'bob', 'carol']);
  });
  it('skips the MatrixMarket size line', () => {
    const r = parseEdgeList('%%MatrixMarket matrix coordinate pattern symmetric\n3 3 2\n1 2\n2 3\n');
    expect(r.n).toBe(3);
    expect(r.edges.length).toBe(4);
  });
  it('round-trips through the text format', () => {
    const edges = new Uint32Array([0, 1, 1, 2, 2, 3]);
    const r = parseEdgeList(toEdgeListText(4, edges, ['model: test']));
    expect([...r.edges]).toEqual([...edges]);
  });
});

describe('parameter files', () => {
  it('round-trips including infinity', () => {
    const file = JSON.parse(JSON.stringify(toParameterFile('GIRG', { n: 10, alpha: Infinity, ple: 2.5 })));
    expect(parseParameterFile(file, 'HRG')).toEqual({ model: 'GIRG', params: { n: 10, alpha: Infinity, ple: 2.5 } });
  });
  it('reads the legacy prototype format', () => {
    const legacy = { nodes: 500, powerLawExponent: 2.7, alpha: 2147483647, averageDegree: 8, dimension: 3, seeds: { weights: 1, positions: 2, sampling: 3 } };
    expect(parseParameterFile(legacy, 'GIRG').params).toEqual({
      n: 500, ple: 2.7, alpha: Infinity, deg: 8, dimension: 3, weightSeed: 1, positionSeed: 2, samplingSeed: 3,
    });
  });
  it('rejects garbage', () => {
    expect(() => parseParameterFile([], 'GIRG')).toThrow();
    expect(() => parseParameterFile({ format: 'iceberg-params', model: 'XYZ' }, 'GIRG')).toThrow();
  });
});
