import { MODELS, MODEL_IDS, type ModelDef } from '../models';
import type { ParamValues } from '../types';
import { fixedSpec, specFromJSON, specToJSON, type ModelSpec } from '../spec';

/** JSON format used for exporting / importing generator parameters. */
export interface ParameterFile {
  format: 'iceberg-params';
  version: 1;
  model: ModelDef['id'];
  params: Record<string, number | boolean | string>;
}

export function toParameterFile(model: ModelDef['id'], params: ParamValues): ParameterFile {
  const out: ParameterFile['params'] = {};
  for (const [k, v] of Object.entries(params)) out[k] = v === Infinity ? 'Infinity' : v;
  return { format: 'iceberg-params', version: 1, model, params: out };
}

/** Keys used by the original ICEBERG prototype, mapped to the current parameter keys. */
const LEGACY_KEYS: Record<string, string> = {
  nodes: 'n',
  powerLawExponent: 'ple',
  averageDegree: 'deg',
};
const LEGACY_SEEDS: Record<ModelDef['id'], Record<string, string>> = {
  GIRG: { weights: 'weightSeed', positions: 'positionSeed', sampling: 'samplingSeed' },
  HRG: { radii: 'radiiSeed', angel: 'anglesSeed', angle: 'anglesSeed', sampling: 'samplingSeed' },
  RGG: {},
};

/**
 * Parses a parameter file. Accepts the current format as well as the legacy
 * prototype format (`{ nodes, powerLawExponent, seeds: {...} }`), in which
 * case `fallbackModel` decides which model the values belong to.
 * Unknown keys are ignored; only known parameters are returned.
 */
export function parseParameterFile(
  json: unknown,
  fallbackModel: ModelDef['id'],
): { model: ModelDef['id']; params: Partial<ParamValues> } {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    throw new Error('Expected a JSON object.');
  }
  const obj = json as Record<string, unknown>;

  let model = fallbackModel;
  let raw: Record<string, unknown>;
  if (obj.format === 'iceberg-params') {
    if (!MODEL_IDS.includes(obj.model as ModelDef['id'])) throw new Error(`Unknown model "${String(obj.model)}".`);
    model = obj.model as ModelDef['id'];
    raw = (obj.params ?? {}) as Record<string, unknown>;
  } else {
    raw = {};
    for (const [k, v] of Object.entries(obj)) raw[LEGACY_KEYS[k] ?? k] = v;
    if (typeof obj.seeds === 'object' && obj.seeds) {
      for (const [k, v] of Object.entries(obj.seeds)) {
        const key = LEGACY_SEEDS[model][k];
        if (key) raw[key] = v;
      }
    }
    // The prototype encoded alpha = ∞ as INT_MAX.
    if (model === 'GIRG' && raw.alpha === 2147483647) raw.alpha = Infinity;
  }

  const params: Partial<ParamValues> = {};
  for (const def of MODELS[model].params) {
    const v = raw[def.key];
    if (def.kind === 'bool' && typeof v === 'boolean') params[def.key] = v;
    else if (def.kind !== 'bool' && typeof v === 'number') params[def.key] = v;
    else if (def.kind !== 'bool' && (v === 'Infinity' || v === 'inf')) params[def.key] = Infinity;
  }
  return { model, params };
}

// ---------------------------------------------------------------- version 2: full generation spec (ranges)


export interface SpecFile {
  format: 'iceberg-params';
  version: 2;
  model: ModelDef['id'];
  spec: unknown;
}

export function toSpecFile(model: ModelDef['id'], spec: ModelSpec): SpecFile {
  return { format: 'iceberg-params', version: 2, model, spec: specToJSON(spec) };
}

/**
 * Reads a parameter file of any version. Version 1 and legacy files contain
 * single values; they become a spec with all parameters (and seeds) fixed.
 */
export function parseSpecFile(json: unknown, fallbackModel: ModelDef['id']): { model: ModelDef['id']; spec: ModelSpec; count: number } {
  const obj = json as Record<string, unknown> | null;
  if (obj && typeof obj === 'object' && !Array.isArray(obj) && obj.format === 'iceberg-params' && obj.version === 2) {
    if (!MODEL_IDS.includes(obj.model as ModelDef['id'])) throw new Error(`Unknown model "${String(obj.model)}".`);
    const model = obj.model as ModelDef['id'];
    const spec = specFromJSON(model, obj.spec);
    return { model, spec, count: Object.keys((obj.spec as { params?: object })?.params ?? {}).length };
  }
  const { model, params } = parseParameterFile(json, fallbackModel);
  return { model, spec: fixedSpec(model, params), count: Object.keys(params).length };
}
