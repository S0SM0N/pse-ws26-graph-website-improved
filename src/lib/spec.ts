import { MODELS, validateParam, validateParams, type ModelDef, type ParamDef } from './models';
import type { ParamValues } from './types';

/**
 * Declarative generation spec: every parameter is either fixed or a range.
 * The data set content for a model is the cartesian product of all parameter
 * values times the number of repetitions.
 */
export type Scale = 'lin' | 'log' | 'hyp';

export const SCALES: { id: Scale; label: string; help: string }[] = [
  { id: 'lin', label: 'lin', help: 'Linear: equal differences between steps' },
  { id: 'log', label: 'log', help: 'Logarithmic: equal ratios between steps (requires positive values)' },
  { id: 'hyp', label: 'hyp', help: 'Hyperbolic: equally spaced in 1/x, dense at the small end (requires positive values)' },
];

export type ParamSpec =
  | { mode: 'fixed'; value: number | boolean }
  | { mode: 'range'; from: number; to: number; steps: number; scale: Scale }
  /** Boolean parameters only: both `false` and `true`. */
  | { mode: 'both' };

export interface ModelSpec {
  params: Record<string, ParamSpec>;
  /** Seed parameters that get a fresh random value for every graph. */
  randomSeeds: string[];
  repetitions: number;
}

export type GenModel = ModelDef['id'];

/** Upper limit for the number of graphs one spec may produce. */
export const MAX_GRAPHS = 2000;
export const MAX_STEPS = 500;

export function defaultSpec(model: GenModel): ModelSpec {
  const params: Record<string, ParamSpec> = {};
  for (const p of MODELS[model].params) params[p.key] = { mode: 'fixed', value: p.default };
  return {
    params,
    randomSeeds: MODELS[model].params.filter((p) => p.kind === 'seed').map((p) => p.key),
    repetitions: 1,
  };
}

/** Whether a parameter may be given as a range (numeric, non-seed). */
export const rangeable = (p: ParamDef) => p.kind === 'int' || p.kind === 'float';

const clean = (v: number) => Number(v.toPrecision(12));

/**
 * The values of a range. `t = i / (steps - 1)`:
 *   lin: a + t·(b − a)
 *   log: a · (b/a)^t
 *   hyp: 1 / (1/a + t·(1/b − 1/a))
 * Integer parameters are rounded; duplicates (after rounding) are dropped.
 */
export function rangeValues(from: number, to: number, steps: number, scale: Scale, integer = false): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < steps; i++) {
    const t = steps === 1 ? 0 : i / (steps - 1);
    let v: number;
    if (i === steps - 1 && steps > 1) v = to;
    else if (scale === 'lin') v = from + t * (to - from);
    else if (scale === 'log') v = from * Math.pow(to / from, t);
    else v = 1 / (1 / from + t * (1 / to - 1 / from));
    v = integer ? Math.round(v) : clean(v);
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

/** All values a single parameter takes under the spec. */
export function paramValues(def: ParamDef, spec: ParamSpec): (number | boolean)[] {
  switch (spec.mode) {
    case 'fixed':
      return [spec.value];
    case 'both':
      return [false, true];
    case 'range':
      return rangeValues(spec.from, spec.to, spec.steps, spec.scale, def.kind === 'int');
  }
}

export interface SpecValidation {
  /** Per parameter error message. */
  errors: Record<string, string>;
  /** Problem with the spec as a whole (too many graphs, invalid combinations, …). */
  global: string | null;
  /** Number of parameter combinations (without repetitions). */
  combinations: number;
}

function validateParamSpec(def: ParamDef, spec: ParamSpec | undefined, randomSeeds: ReadonlySet<string>): string | null {
  if (!spec) return 'Missing value.';
  if (def.kind === 'seed' && randomSeeds.has(def.key)) return null;
  if (spec.mode === 'both') return def.kind === 'bool' ? null : 'Only boolean parameters can take both values.';
  if (spec.mode === 'fixed') return validateParam(def, spec.value);
  if (!rangeable(def)) return 'This parameter cannot be given as a range.';
  const { from, to, steps, scale } = spec;
  if (!Number.isInteger(steps) || steps < 1 || steps > MAX_STEPS) return `Steps must be an integer between 1 and ${MAX_STEPS}.`;
  for (const [name, v] of [['From', from], ['To', to]] as const) {
    const err = validateParam({ ...def, allowInfinity: false }, v);
    if (err) return `${name}: ${err}`;
  }
  if (scale !== 'lin' && (from <= 0 || to <= 0)) return `${scale === 'log' ? 'Logarithmic' : 'Hyperbolic'} ranges need positive bounds.`;
  return null;
}

export function validateSpec(model: GenModel, spec: ModelSpec): SpecValidation {
  const errors: Record<string, string> = {};
  const random = new Set(spec.randomSeeds);
  let combinations = 1;
  for (const def of MODELS[model].params) {
    const err = validateParamSpec(def, spec.params[def.key], random);
    if (err) errors[def.key] = err;
    else if (!(def.kind === 'seed' && random.has(def.key))) combinations *= paramValues(def, spec.params[def.key]).length;
  }
  if (!Number.isInteger(spec.repetitions) || spec.repetitions < 1 || spec.repetitions > 100) {
    errors.__repetitions = 'Repetitions must be an integer between 1 and 100.';
  }
  if (Object.keys(errors).length) return { errors, global: null, combinations };

  const total = combinations * spec.repetitions;
  if (total > MAX_GRAPHS) {
    return { errors, global: `${total.toLocaleString('en')} graphs requested – the limit is ${MAX_GRAPHS}.`, combinations };
  }

  // Cross-parameter constraints (e.g. deg < n) have to hold for every combination.
  let invalid = 0;
  let example = '';
  for (const values of cartesian(model, spec)) {
    const e = validateParams(model, values);
    const keys = Object.keys(e);
    if (keys.length) {
      invalid++;
      example ||= `${MODELS[model].params.find((p) => p.key === keys[0])?.label}: ${e[keys[0]]}`;
    }
  }
  const global = invalid ? `${invalid} of ${combinations} combinations are invalid (${example})` : null;
  return { errors, global, combinations };
}

/** Cartesian product of all parameter values (random seeds keep their placeholder value). */
export function cartesian(model: GenModel, spec: ModelSpec): ParamValues[] {
  const random = new Set(spec.randomSeeds);
  let rows: ParamValues[] = [{}];
  for (const def of MODELS[model].params) {
    const s = spec.params[def.key];
    const values = def.kind === 'seed' && random.has(def.key) ? [s?.mode === 'fixed' ? s.value : 0] : paramValues(def, s);
    const next: ParamValues[] = [];
    for (const row of rows) for (const v of values) next.push({ ...row, [def.key]: v });
    rows = next;
  }
  return rows;
}

export interface Combo {
  /** Identity of the combination; graphs with the same key are reused. */
  key: string;
  values: ParamValues;
  rep: number;
}

const fmtKey = (v: number | boolean) => (typeof v === 'boolean' ? String(v) : v === Infinity ? 'inf' : String(clean(v)));

export function comboKey(model: GenModel, values: ParamValues, randomSeeds: ReadonlySet<string>, rep: number): string {
  const parts = MODELS[model].params.map((p) => `${p.key}=${p.kind === 'seed' && randomSeeds.has(p.key) ? '*' : fmtKey(values[p.key])}`);
  return `${model}|${parts.join('|')}|rep=${rep}`;
}

/** All graphs a (valid) spec describes, in display order. */
export function expandSpec(model: GenModel, spec: ModelSpec): Combo[] {
  const random = new Set(spec.randomSeeds);
  const out: Combo[] = [];
  for (const values of cartesian(model, spec)) {
    for (let rep = 0; rep < spec.repetitions; rep++) {
      out.push({ key: comboKey(model, values, random, rep), values, rep });
    }
  }
  return out;
}

/** Parameters that actually vary under the spec (used for compact labels). */
export function varyingKeys(model: GenModel, spec: ModelSpec): string[] {
  return MODELS[model].params
    .filter((p) => !(p.kind === 'seed' && spec.randomSeeds.includes(p.key)))
    .filter((p) => spec.params[p.key]?.mode !== 'fixed' && paramValues(p, spec.params[p.key]).length > 1)
    .map((p) => p.key);
}

export function specsEqual(a: ModelSpec | undefined, b: ModelSpec | undefined): boolean {
  return !!a && !!b && JSON.stringify(normalise(a)) === JSON.stringify(normalise(b));
}

function normalise(s: ModelSpec) {
  return {
    params: Object.fromEntries(Object.keys(s.params).sort().map((k) => [k, s.params[k]])),
    randomSeeds: [...s.randomSeeds].sort(),
    repetitions: s.repetitions,
  };
}

// ---------------------------------------------------------------- serialisation (Infinity is not valid JSON)

export function specToJSON(spec: ModelSpec): unknown {
  return JSON.parse(JSON.stringify(spec, (_k, v) => (v === Infinity ? 'Infinity' : v)));
}

/** Parses a spec, filling missing / malformed parts with the model defaults. */
export function specFromJSON(model: GenModel, raw: unknown): ModelSpec {
  const base = defaultSpec(model);
  if (typeof raw !== 'object' || raw === null) return base;
  const r = raw as Partial<Record<keyof ModelSpec, unknown>>;
  const num = (v: unknown) => (v === 'Infinity' ? Infinity : typeof v === 'number' ? v : NaN);
  const params = (r.params ?? {}) as Record<string, Record<string, unknown>>;
  for (const def of MODELS[model].params) {
    const p = params[def.key];
    if (!p || typeof p !== 'object') continue;
    if (p.mode === 'fixed') {
      const value = def.kind === 'bool' ? p.value : num(p.value);
      if (def.kind === 'bool' ? typeof value === 'boolean' : !Number.isNaN(value)) base.params[def.key] = { mode: 'fixed', value: value as number | boolean };
    } else if (p.mode === 'both' && def.kind === 'bool') {
      base.params[def.key] = { mode: 'both' };
    } else if (p.mode === 'range' && rangeable(def)) {
      const scale = SCALES.some((s) => s.id === p.scale) ? (p.scale as Scale) : 'lin';
      base.params[def.key] = { mode: 'range', from: num(p.from), to: num(p.to), steps: num(p.steps), scale };
    }
  }
  if (Array.isArray(r.randomSeeds)) {
    const seeds = new Set(MODELS[model].params.filter((p) => p.kind === 'seed').map((p) => p.key));
    base.randomSeeds = (r.randomSeeds as unknown[]).filter((k): k is string => typeof k === 'string' && seeds.has(k));
  }
  if (typeof r.repetitions === 'number') base.repetitions = r.repetitions;
  return base;
}

/** A spec where every parameter is fixed to the given values and no seed is random. */
export function fixedSpec(model: GenModel, values: Partial<ParamValues>): ModelSpec {
  const spec = defaultSpec(model);
  for (const def of MODELS[model].params) {
    const v = values[def.key];
    if (v !== undefined) spec.params[def.key] = { mode: 'fixed', value: v };
  }
  spec.randomSeeds = [];
  return spec;
}
