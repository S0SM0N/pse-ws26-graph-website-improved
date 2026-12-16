import { evaluate, parseFormula, type Formula } from '../formula';
import { PROPERTIES, PROPERTY_BY_ID, PROPERTY_BY_SYMBOL } from '../properties';
import type { GraphMeta } from '../types';

export interface CustomColumn {
  id: string;
  label: string;
  formulaText: string;
}

/** A column as shown in the table / offered in the plot axis selection. */
export interface Column {
  id: string;
  label: string;
  description: string;
  custom: boolean;
  integer: boolean;
}

const STORAGE_KEY = 'iceberg.columns.v1';
const DEFAULT_ACTIVE = ['n', 'm', 'averageDegree', 'maxDegree', 'largestComponent', 'diameter', 'clustering'];

interface Persisted {
  active: string[];
  custom: CustomColumn[];
}

function load(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Persisted;
      if (Array.isArray(p.active) && Array.isArray(p.custom)) return p;
    }
  } catch {
    /* ignore corrupt storage */
  }
  return { active: DEFAULT_ACTIVE, custom: [] };
}

/** Table column configuration including user-defined formula columns (persisted in localStorage). */
class Columns {
  active = $state<string[]>([]);
  custom = $state<CustomColumn[]>([]);

  /** Parsed formulas of all custom columns (or their parse error). */
  readonly compiled = $derived(
    new Map(
      this.custom.map((c) => {
        const r = parseFormula(c.formulaText, PROPERTY_BY_SYMBOL.keys());
        return [c.id, r.ok ? { formula: r.formula as Formula, error: null } : { formula: null, error: `${r.error} (at ${r.position + 1})` }];
      }),
    ),
  );

  readonly all = $derived<Column[]>([
    ...PROPERTIES.map((p) => ({ id: p.id, label: p.label, description: `${p.description} · symbol ${p.symbol}`, custom: false, integer: !!p.integer })),
    ...this.custom.map((c) => ({ id: c.id, label: c.label, description: `Custom: ${c.formulaText}`, custom: true, integer: false })),
  ]);

  readonly visible = $derived(this.active.map((id) => this.all.find((c) => c.id === id)).filter((c): c is Column => !!c));

  constructor() {
    const p = typeof localStorage !== 'undefined' ? load() : { active: DEFAULT_ACTIVE, custom: [] };
    this.active = p.active;
    this.custom = p.custom;
    $effect.root(() => {
      $effect(() => {
        const data: Persisted = { active: $state.snapshot(this.active), custom: $state.snapshot(this.custom) };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      });
    });
  }

  toggle(id: string) {
    if (this.active.includes(id)) this.active = this.active.filter((x) => x !== id);
    else this.active.push(id);
  }

  addCustom(label: string, formulaText: string): string {
    const id = `custom_${Date.now().toString(36)}`;
    this.custom.push({ id, label: label.trim() || 'Custom', formulaText });
    this.active.push(id);
    return id;
  }

  updateCustom(id: string, patch: Partial<Omit<CustomColumn, 'id'>>) {
    const c = this.custom.find((x) => x.id === id);
    if (c) Object.assign(c, patch);
  }

  removeCustom(id: string) {
    this.custom = this.custom.filter((c) => c.id !== id);
    this.active = this.active.filter((x) => x !== id);
  }

  /** Numeric value of a column for one graph (`undefined` = not available / pending). */
  value(g: GraphMeta, id: string): number | undefined {
    const prop = PROPERTY_BY_ID.get(id);
    if (prop) return prop.get(g);
    const f = this.compiled.get(id)?.formula;
    if (!f) return undefined;
    let missing = false;
    const v = evaluate(f, (sym) => {
      const x = PROPERTY_BY_SYMBOL.get(sym)?.get(g);
      if (x === undefined) missing = true;
      return x;
    });
    return missing ? undefined : v;
  }
}

export const columns = new Columns();
