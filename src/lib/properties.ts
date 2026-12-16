import type { GraphMeta, GraphStats } from './types';

/** A numeric column that can be shown in the table, used in plots and referenced in formulas. */
export interface PropertyDef {
  id: string;
  label: string;
  /** Symbol usable in custom formulas. */
  symbol: string;
  description: string;
  group: 'parameter' | 'property';
  get: (g: GraphMeta) => number | undefined;
  /** Display as integer. */
  integer?: boolean;
}

const param = (key: string) => (g: GraphMeta) => {
  const v = g.params[key];
  return typeof v === 'number' ? v : undefined;
};
const stat = (key: keyof GraphStats) => (g: GraphMeta) => {
  const v = g.stats?.[key];
  return typeof v === 'number' ? v : undefined;
};

export const PROPERTIES: PropertyDef[] = [
  // --- generator parameters ---
  { id: 'n', label: 'Nodes', symbol: 'n', description: 'Number of nodes n', group: 'parameter', get: (g) => g.n, integer: true },
  { id: 'dimension', label: 'Dimension', symbol: 'd', description: 'Dimension of the ground space', group: 'parameter', get: param('dimension'), integer: true },
  { id: 'targetDeg', label: 'Target avg. degree', symbol: 'deg', description: 'Expected average degree passed to the generator', group: 'parameter', get: param('deg') },
  { id: 'ple', label: 'Power-law exponent', symbol: 'ple', description: 'GIRG power-law exponent β', group: 'parameter', get: param('ple') },
  { id: 'alpha', label: 'Alpha', symbol: 'alpha', description: 'GIRG / HRG alpha', group: 'parameter', get: param('alpha') },
  { id: 'temperature', label: 'Temperature', symbol: 'T', description: 'HRG temperature', group: 'parameter', get: param('temperature') },
  { id: 'radius', label: 'Radius', symbol: 'r', description: 'RGG connection radius', group: 'parameter', get: param('radius') },
  // --- measured properties ---
  { id: 'm', label: 'Edges', symbol: 'm', description: 'Number of edges m', group: 'property', get: (g) => g.m, integer: true },
  { id: 'averageDegree', label: 'Avg. degree', symbol: 'avg_deg', description: 'Measured average degree 2m / n', group: 'property', get: stat('averageDegree') },
  { id: 'minDegree', label: 'Min. degree', symbol: 'min_deg', description: 'Smallest node degree', group: 'property', get: stat('minDegree'), integer: true },
  { id: 'maxDegree', label: 'Max. degree', symbol: 'max_deg', description: 'Largest node degree', group: 'property', get: stat('maxDegree'), integer: true },
  { id: 'density', label: 'Density', symbol: 'dens', description: '2m / (n(n−1))', group: 'property', get: stat('density') },
  { id: 'components', label: 'Components', symbol: 'cc', description: 'Number of connected components', group: 'property', get: stat('components'), integer: true },
  { id: 'largestComponent', label: 'Largest component', symbol: 'lcc', description: 'Size of the largest connected component', group: 'property', get: stat('largestComponent'), integer: true },
  { id: 'isolatedNodes', label: 'Isolated nodes', symbol: 'iso', description: 'Nodes with degree 0', group: 'property', get: stat('isolatedNodes'), integer: true },
  { id: 'diameter', label: 'Diameter (LCC)', symbol: 'diam', description: 'Exact diameter of the largest connected component', group: 'property', get: stat('diameter'), integer: true },
  { id: 'triangles', label: 'Triangles', symbol: 'tri', description: 'Number of triangles', group: 'property', get: stat('triangles'), integer: true },
  { id: 'clustering', label: 'Clustering (global)', symbol: 'cl', description: 'Transitivity: 3·triangles / connected triples', group: 'property', get: stat('clustering') },
  { id: 'localClustering', label: 'Clustering (avg. local)', symbol: 'lcl', description: 'Average local clustering coefficient', group: 'property', get: stat('averageLocalClustering') },
  { id: 'generationMs', label: 'Generation time [ms]', symbol: 'gen_ms', description: 'Wall-clock time of the generator', group: 'property', get: (g) => g.generationMs },
];

export const PROPERTY_BY_ID = new Map(PROPERTIES.map((p) => [p.id, p]));
export const PROPERTY_BY_SYMBOL = new Map(PROPERTIES.map((p) => [p.symbol, p]));

export function formatNumber(v: number | undefined, integer = false): string {
  if (v === undefined || Number.isNaN(v)) return '–';
  if (v === Infinity) return '∞';
  if (v === -Infinity) return '−∞';
  if (integer || Number.isInteger(v)) return v.toLocaleString('en-US');
  const abs = Math.abs(v);
  if (abs !== 0 && (abs < 1e-3 || abs >= 1e6)) return v.toExponential(3);
  return v.toLocaleString('en-US', { maximumFractionDigits: 4 });
}
