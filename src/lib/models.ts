import { MAX_SEED, randomSeed } from './random';
import type { GenerateRequest, GraphModel, ParamValues } from './types';

/**
 * Declarative description of every model parameter. The parameter form, the
 * validation, the JSON import/export and the table columns are all driven by
 * these definitions, so adding a parameter only requires touching this file.
 */
export interface ParamDef {
  key: string;
  label: string;
  /** Short symbol, also usable inside custom table formulas. */
  symbol: string;
  kind: 'int' | 'float' | 'bool' | 'seed';
  default: number | boolean;
  min?: number;
  max?: number;
  /** If true, `min` itself is not allowed (strict inequality). */
  minExclusive?: boolean;
  maxExclusive?: boolean;
  step?: number;
  /** Float parameter may be set to +Infinity via a checkbox (GIRG alpha). */
  allowInfinity?: boolean;
  help: string;
}

export interface ModelDef {
  id: Exclude<GraphModel, 'IMPORT'>;
  name: string;
  description: string;
  params: ParamDef[];
}

const seed = (key: string, label: string, symbol: string, def: number): ParamDef => ({
  key,
  label,
  symbol,
  kind: 'seed',
  default: def,
  min: 0,
  max: MAX_SEED,
  help: `${label}. Tick "random" to draw a fresh seed for every generated graph.`,
});

export const MODELS: Record<ModelDef['id'], ModelDef> = {
  RGG: {
    id: 'RGG',
    name: 'Random Geometric Graph',
    description:
      'Nodes are placed uniformly at random in the unit cube; two nodes are connected iff their distance is below the radius r.',
    params: [
      { key: 'n', label: 'Nodes', symbol: 'n', kind: 'int', default: 2000, min: 1, max: 500_000, help: 'Number of nodes.' },
      { key: 'dimension', label: 'Dimension', symbol: 'd', kind: 'int', default: 2, min: 1, max: 3, help: 'Dimension of the ground space (1–3).' },
      { key: 'radius', label: 'Radius', symbol: 'r', kind: 'float', default: 0.04, min: 0, max: 1, minExclusive: true, step: 0.005, help: 'Connection radius.' },
      { key: 'torus', label: 'Torus topology', symbol: 'torus', kind: 'bool', default: true, help: 'Measure distances on the torus (no boundary effects).' },
      seed('seed', 'Position seed', 'seed', 42),
    ],
  },
  GIRG: {
    id: 'GIRG',
    name: 'Geometric Inhomogeneous Random Graph',
    description:
      'Nodes get power-law weights and random positions on the torus; edge probability grows with the weights and shrinks with distance.',
    params: [
      { key: 'n', label: 'Nodes', symbol: 'n', kind: 'int', default: 10_000, min: 1, max: 5_000_000, help: 'Number of nodes.' },
      { key: 'dimension', label: 'Dimension', symbol: 'd', kind: 'int', default: 2, min: 1, max: 5, help: 'Dimension of the torus (1–5). Only the first three are drawn.' },
      { key: 'ple', label: 'Power-law exponent', symbol: 'ple', kind: 'float', default: 2.5, min: 2, max: 10, minExclusive: true, step: 0.1, help: 'Exponent β of the weight distribution (β > 2).' },
      { key: 'alpha', label: 'Alpha', symbol: 'alpha', kind: 'float', default: Infinity, min: 1, max: 1e6, minExclusive: true, step: 0.1, allowInfinity: true, help: 'Temperature parameter α > 1; ∞ yields the threshold model.' },
      { key: 'deg', label: 'Average degree', symbol: 'deg', kind: 'float', default: 10, min: 0, minExclusive: true, step: 1, help: 'Expected average degree (must be smaller than n).' },
      seed('weightSeed', 'Weight seed', 'wseed', 12),
      seed('positionSeed', 'Position seed', 'pseed', 130),
      seed('samplingSeed', 'Sampling seed', 'sseed', 1400),
    ],
  },
  HRG: {
    id: 'HRG',
    name: 'Hyperbolic Random Graph',
    description:
      'Nodes are sampled in a hyperbolic disk; nodes that are close in hyperbolic distance are likely to be connected.',
    params: [
      { key: 'n', label: 'Nodes', symbol: 'n', kind: 'int', default: 10_000, min: 1, max: 5_000_000, help: 'Number of nodes.' },
      { key: 'alpha', label: 'Alpha', symbol: 'alpha', kind: 'float', default: 0.75, min: 0.5, max: 10, minExclusive: true, step: 0.05, help: 'Radial dispersion α > 0.5; power-law exponent is 2α + 1.' },
      { key: 'temperature', label: 'Temperature', symbol: 'T', kind: 'float', default: 0, min: 0, max: 1, maxExclusive: true, step: 0.05, help: 'Temperature 0 ≤ T < 1 (0 = threshold model).' },
      { key: 'deg', label: 'Average degree', symbol: 'deg', kind: 'float', default: 10, min: 0, minExclusive: true, step: 1, help: 'Expected average degree (must be smaller than n).' },
      { key: 'nkr', label: 'NetworKit radius estimation', symbol: 'nkr', kind: 'bool', default: false, help: 'Estimate the disk radius like NetworKit does.' },
      seed('radiiSeed', 'Radii seed', 'rseed', 12),
      seed('anglesSeed', 'Angle seed', 'aseed', 130),
      seed('samplingSeed', 'Sampling seed', 'sseed', 1400),
    ],
  },
};

export const MODEL_IDS = Object.keys(MODELS) as ModelDef['id'][];

export function defaultParams(model: ModelDef['id']): ParamValues {
  return Object.fromEntries(MODELS[model].params.map((p) => [p.key, p.default]));
}

export type ValidationErrors = Record<string, string>;

/** Validates one parameter. Returns an error message or `null`. */
export function validateParam(def: ParamDef, value: unknown): string | null {
  if (def.kind === 'bool') return typeof value === 'boolean' ? null : 'Must be true or false.';
  if (typeof value !== 'number' || Number.isNaN(value)) return 'Please enter a number.';
  if (value === Infinity && def.allowInfinity) return null;
  if (!Number.isFinite(value)) return 'Value must be finite.';
  if ((def.kind === 'int' || def.kind === 'seed') && !Number.isInteger(value)) return 'Must be an integer.';
  if (def.min !== undefined) {
    if (def.minExclusive ? value <= def.min : value < def.min) {
      return `Must be ${def.minExclusive ? '>' : '≥'} ${def.min}.`;
    }
  }
  if (def.max !== undefined) {
    if (def.maxExclusive ? value >= def.max : value > def.max) {
      return `Must be ${def.maxExclusive ? '<' : '≤'} ${def.max.toLocaleString('en')}.`;
    }
  }
  return null;
}

/** Validates all parameters of a model, including cross-parameter constraints. */
export function validateParams(model: ModelDef['id'], values: ParamValues): ValidationErrors {
  const errors: ValidationErrors = {};
  for (const def of MODELS[model].params) {
    const err = validateParam(def, values[def.key]);
    if (err) errors[def.key] = err;
  }
  const n = values.n as number;
  const deg = values.deg as number | undefined;
  if (deg !== undefined && !errors.deg && !errors.n && deg >= n) {
    errors.deg = 'Average degree must be smaller than the number of nodes.';
  }
  return errors;
}

/**
 * Turns form values into a concrete request: seeds marked as "random" are
 * replaced by fresh random numbers so the stored params are reproducible.
 */
export function resolveRequest(
  model: ModelDef['id'],
  values: ParamValues,
  randomSeeds: ReadonlySet<string>,
): GenerateRequest {
  const params: ParamValues = { ...values };
  for (const def of MODELS[model].params) {
    if (def.kind === 'seed' && randomSeeds.has(def.key)) params[def.key] = randomSeed();
  }
  return { model, params };
}

/** Rough upper bound for the number of edges, used to warn before huge jobs. */
export function estimateEdges(model: ModelDef['id'], values: ParamValues): number {
  const n = Number(values.n) || 0;
  if (model === 'RGG') {
    const d = Number(values.dimension) || 2;
    const r = Number(values.radius) || 0;
    const ballVolume = d === 1 ? 2 * r : d === 2 ? Math.PI * r * r : (4 / 3) * Math.PI * r ** 3;
    return (n * (n - 1) * Math.min(1, ballVolume)) / 2;
  }
  return (n * (Number(values.deg) || 0)) / 2;
}

/** Human-readable label like `GIRG n=10000 d=2 ple=2.5`. */
export function describeParams(model: GraphModel, params: ParamValues): string {
  if (model === 'IMPORT') return 'imported';
  return MODELS[model].params
    .filter((p) => p.kind !== 'seed' && p.kind !== 'bool')
    .map((p) => `${p.symbol}=${formatParam(params[p.key])}`)
    .join(' ');
}

export function formatParam(v: number | boolean | undefined): string {
  if (v === undefined) return '–';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (v === Infinity) return '∞';
  return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(6)));
}
