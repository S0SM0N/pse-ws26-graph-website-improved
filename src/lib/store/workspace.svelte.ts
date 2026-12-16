import { SvelteSet } from 'svelte/reactivity';
import { db } from './db';
import { graphWorker } from '../worker/client';
import { formatParam, MODELS, resolveRequest } from '../models';
import { expandSpec, specFromJSON, specToJSON, varyingKeys, type Combo, type GenModel, type ModelSpec } from '../spec';
import type { Dataset, GraphData, GraphMeta, ParamValues } from '../types';

const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export interface GenerationPlan {
  combos: Combo[];
  keep: GraphMeta[];
  remove: GraphMeta[];
  create: Combo[];
}

/** `GIRG n=1000 ple=2.5 #2` – lists the varying parameters (or all if nothing varies). */
function autoLabel(model: GenModel, params: ParamValues, varying: string[], rep: number | null): string {
  const defs = MODELS[model].params.filter((p) => (varying.length ? varying.includes(p.key) : p.kind !== 'seed' && p.kind !== 'bool'));
  const parts = defs.map((p) => `${p.symbol}=${formatParam(params[p.key])}`);
  return `${model} ${parts.join(' ')}${rep !== null ? ` #${rep + 1}` : ''}`;
}

export interface Toast {
  id: number;
  kind: 'info' | 'error' | 'success';
  text: string;
}

/** Central application state: datasets, graphs, selection and background jobs. */
class Workspace {
  datasets = $state<Dataset[]>([]);
  activeDatasetId = $state<string | null>(null);
  activeGraphId = $state<string | null>(null);
  /** Graph ids ticked in the sidebar (used for export / plots). */
  selected = new SvelteSet<string>();
  loaded = $state(false);
  persistent = $state(true);

  /** Current job description, e.g. "Generating 3 / 10". `null` when idle. */
  job = $state<string | null>(null);
  jobProgress = $state<number | null>(null);
  private cancelRequested = false;

  toasts = $state<Toast[]>([]);
  private toastId = 0;

  readonly activeDataset = $derived(this.datasets.find((d) => d.id === this.activeDatasetId) ?? null);
  readonly activeGraph = $derived(this.activeDataset?.graphs.find((g) => g.id === this.activeGraphId) ?? null);

  /** Recently used graph payloads; graphs that could not be persisted are pinned. */
  private cache = new Map<string, GraphData>();
  private pinned = new Map<string, GraphData>();

  async init() {
    try {
      const stored = await db.loadDatasets();
      this.datasets = stored.sort((a, b) => a.createdAt - b.createdAt);
    } catch (e) {
      this.persistent = false;
      this.notify('error', `Browser storage unavailable – graphs will not survive a reload (${(e as Error).message}).`);
    }
    if (this.datasets.length === 0) this.createDataset('My first data set');
    this.activeDatasetId ??= this.datasets[0].id;
    this.loaded = true;
    // Finish property computations that were interrupted by a reload.
    for (const ds of this.datasets) for (const g of ds.graphs) if (!g.stats && !g.statsError) void this.computeStats(g.id);
  }

  notify(kind: Toast['kind'], text: string, timeout = kind === 'error' ? 8000 : 4000) {
    const id = ++this.toastId;
    this.toasts.push({ id, kind, text });
    setTimeout(() => this.dismiss(id), timeout);
  }

  dismiss(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
  }

  // ---------------------------------------------------------------- datasets

  private async persist(ds: Dataset) {
    if (!this.persistent) return;
    try {
      await db.saveDataset($state.snapshot(ds) as Dataset);
    } catch (e) {
      this.notify('error', `Could not save data set: ${(e as Error).message}`);
    }
  }

  createDataset(name: string): Dataset {
    const ds: Dataset = { id: uid('ds'), name: name.trim() || 'Data set', createdAt: Date.now(), graphs: [] };
    this.datasets.push(ds);
    this.activeDatasetId = ds.id;
    this.activeGraphId = null;
    void this.persist(this.datasets[this.datasets.length - 1]);
    return ds;
  }

  renameDataset(id: string, name: string) {
    const ds = this.datasets.find((d) => d.id === id);
    if (!ds || !name.trim()) return;
    ds.name = name.trim();
    void this.persist(ds);
  }

  async deleteDataset(id: string) {
    const ds = this.datasets.find((d) => d.id === id);
    if (!ds) return;
    this.datasets = this.datasets.filter((d) => d.id !== id);
    for (const g of ds.graphs) this.forgetGraph(g.id);
    if (this.activeDatasetId === id) {
      this.activeDatasetId = this.datasets[0]?.id ?? null;
      this.activeGraphId = null;
    }
    if (this.persistent) {
      await db.deleteDataset(id).catch(() => {});
      await Promise.all(ds.graphs.map((g) => db.deleteGraphData(g.id).catch(() => {})));
    }
    if (this.datasets.length === 0) this.createDataset('Data set');
  }

  selectDataset(id: string) {
    if (this.activeDatasetId === id) return;
    this.activeDatasetId = id;
    this.selected.clear();
    const graphs = this.activeDataset?.graphs ?? [];
    this.activeGraphId = graphs.at(-1)?.id ?? null;
  }

  // ------------------------------------------------------------------ graphs

  findGraph(id: string): { ds: Dataset; graph: GraphMeta } | null {
    for (const ds of this.datasets) {
      const graph = ds.graphs.find((g) => g.id === id);
      if (graph) return { ds, graph };
    }
    return null;
  }

  private forgetGraph(id: string) {
    this.cache.delete(id);
    this.pinned.delete(id);
    this.selected.delete(id);
  }

  async getData(id: string): Promise<GraphData | null> {
    const hit = this.pinned.get(id) ?? this.cache.get(id);
    if (hit) return hit;
    if (!this.persistent) return null;
    const data = (await db.loadGraphData(id)) ?? null;
    if (data) this.remember(id, data);
    return data;
  }

  private remember(id: string, data: GraphData) {
    this.cache.delete(id);
    this.cache.set(id, data);
    while (this.cache.size > 6) this.cache.delete(this.cache.keys().next().value!);
  }

  private async addGraph(datasetId: string, meta: GraphMeta, data: GraphData, activate = true) {
    const ds = this.datasets.find((d) => d.id === datasetId);
    if (!ds) throw new Error('Data set no longer exists');
    this.remember(meta.id, data);
    if (this.persistent) {
      try {
        await db.saveGraphData(meta.id, data);
      } catch (e) {
        this.pinned.set(meta.id, data);
        this.notify('error', `Graph too large for browser storage – kept in memory only (${(e as Error).message}).`);
      }
    } else {
      this.pinned.set(meta.id, data);
    }
    ds.graphs.push(meta);
    await this.persist(ds);
    if (activate && this.activeDatasetId === datasetId) this.activeGraphId = meta.id;
    void this.computeStats(meta.id);
  }

  renameGraph(id: string, label: string) {
    const hit = this.findGraph(id);
    if (!hit || !label.trim()) return;
    hit.graph.label = label.trim();
    hit.graph.autoLabel = false;
    void this.persist(hit.ds);
  }

  async deleteGraphs(ids: string[]) {
    const set = new Set(ids);
    for (const ds of this.datasets) {
      const before = ds.graphs.length;
      ds.graphs = ds.graphs.filter((g) => !set.has(g.id));
      if (ds.graphs.length !== before) void this.persist(ds);
    }
    for (const id of ids) {
      this.forgetGraph(id);
      if (this.persistent) void db.deleteGraphData(id).catch(() => {});
    }
    if (this.activeGraphId && set.has(this.activeGraphId)) this.activeGraphId = this.activeDataset?.graphs.at(-1)?.id ?? null;
  }

  async computeStats(id: string) {
    const data = await this.getData(id);
    const hit = this.findGraph(id);
    if (!data || !hit) return;
    try {
      const stats = await graphWorker.call({ type: 'stats', n: hit.graph.n, edges: data.edges });
      const again = this.findGraph(id); // may have been deleted meanwhile
      if (!again) return;
      again.graph.stats = stats;
      again.graph.statsError = undefined;
      void this.persist(again.ds);
    } catch (e) {
      const again = this.findGraph(id);
      if (again && (e as Error).message !== 'Cancelled') {
        again.graph.statsError = (e as Error).message;
        void this.persist(again.ds);
      }
    }
  }

  // -------------------------------------------------------------- generation

  /**
   * Compares the graphs of `model` in a data set with the expansion of `spec`:
   * graphs whose combination is still wanted are kept, all others removed,
   * and missing combinations have to be created.
   */
  plan(datasetId: string | null, model: GenModel, spec: ModelSpec, resample = false): GenerationPlan {
    const combos = expandSpec(model, spec);
    const ds = this.datasets.find((d) => d.id === datasetId);
    const existing = ds?.graphs.filter((g) => g.model === model) ?? [];
    const wanted = new Set(combos.map((c) => c.key));
    const byKey = new Map<string, GraphMeta>();
    if (!resample) for (const g of existing) if (g.specKey && wanted.has(g.specKey) && !byKey.has(g.specKey)) byKey.set(g.specKey, g);
    const kept = new Set(byKey.values());
    return {
      combos,
      keep: [...kept],
      remove: existing.filter((g) => !kept.has(g)),
      create: combos.filter((c) => !byKey.has(c.key)),
    };
  }

  /** The spec last applied to a data set for a model, if any. */
  appliedSpec(datasetId: string | null, model: GenModel): ModelSpec | undefined {
    const raw = this.datasets.find((d) => d.id === datasetId)?.specs?.[model];
    return raw ? specFromJSON(model, raw) : undefined;
  }

  /**
   * Declarative generation: afterwards the graphs of `model` in the active data
   * set are exactly the cartesian product described by `spec`. Unchanged
   * combinations are reused unless `resample` is set.
   */
  async apply(model: GenModel, spec: ModelSpec, { resample = false } = {}) {
    const datasetId = this.activeDatasetId ?? this.createDataset('Data set').id;
    const plan = this.plan(datasetId, model, spec, resample);
    const varying = varyingKeys(model, spec);
    const order = new Map(plan.combos.map((c, i) => [c.key, i]));
    const random = new Set(spec.randomSeeds);

    this.cancelRequested = false;
    let done = 0;
    try {
      if (plan.remove.length) await this.deleteGraphs(plan.remove.map((g) => g.id));

      for (const combo of plan.create) {
        if (this.cancelRequested) break;
        this.job = `Generating graph ${done + 1} / ${plan.create.length}`;
        this.jobProgress = plan.create.length > 1 ? done / plan.create.length : null;
        const req = resolveRequest(model, combo.values, random);
        const res = await graphWorker.call({ type: 'generate', req });
        const meta: GraphMeta = {
          id: uid('g'),
          label: autoLabel(model, req.params, varying, spec.repetitions > 1 ? combo.rep : null),
          model,
          params: req.params,
          n: res.data.positions.length / res.dimension,
          m: res.data.edges.length / 2,
          dimension: res.dimension,
          torus: res.torus,
          hyperbolic: res.hyperbolic,
          createdAt: Date.now(),
          generationMs: res.generationMs,
          stats: null,
          specKey: combo.key,
          autoLabel: true,
        };
        await this.addGraph(datasetId, meta, res.data, done === 0 && !this.activeGraph);
        done++;
      }

      const ds = this.datasets.find((d) => d.id === datasetId);
      if (ds) {
        // Order the model's graphs like the spec (parameter order, then repetition).
        const others = ds.graphs.filter((g) => g.model !== model);
        const mine = ds.graphs.filter((g) => g.model === model).sort((a, b) => (order.get(a.specKey!) ?? 1e9) - (order.get(b.specKey!) ?? 1e9));
        // Keep automatic labels in sync with what varies in the current spec.
        for (const g of mine) {
          if (!g.autoLabel) continue;
          const rep = Number(/\|rep=(\d+)$/.exec(g.specKey ?? '')?.[1] ?? 0);
          g.label = autoLabel(model, g.params, varying, spec.repetitions > 1 ? rep : null);
        }
        ds.graphs = [...others, ...mine];
        if (!this.cancelRequested) ds.specs = { ...(ds.specs ?? {}), [model]: specToJSON(spec) };
        if (!this.activeGraph) this.activeGraphId = mine[0]?.id ?? null;
        await this.persist(ds);
      }

      const summary = `${done} generated, ${plan.keep.length} kept, ${plan.remove.length} removed`;
      if (this.cancelRequested) this.notify('info', `Stopped – ${summary}. Press Generate again to continue.`);
      else this.notify('success', plan.create.length + plan.remove.length === 0 ? 'Already up to date.' : `Done: ${summary}.`);
    } catch (e) {
      if ((e as Error).message === 'Cancelled') this.notify('info', `Cancelled after ${done} graph(s). Press Generate again to continue.`);
      else this.notify('error', `Generation failed: ${(e as Error).message}`);
    } finally {
      this.job = null;
      this.jobProgress = null;
    }
  }

  /** Imports an edge list file and computes a layout with WEmbed. */
  async importFile(file: File, dimension: 2 | 3, label?: string) {
    const datasetId = this.activeDatasetId ?? this.createDataset('Data set').id;
    this.cancelRequested = false;
    try {
      this.job = `Reading ${file.name}…`;
      const parsed = await graphWorker.call({ type: 'parseEdgeList', text: await file.text() });
      if (parsed.edges.length === 0) throw new Error('The file contains no valid edges.');
      this.job = `Computing ${dimension}D layout for ${parsed.n.toLocaleString()} nodes…`;
      const t0 = performance.now();
      const positions = await graphWorker.call({ type: 'embed', n: parsed.n, edges: parsed.edges, dimension });
      const meta: GraphMeta = {
        id: uid('g'),
        label: label?.trim() || file.name.replace(/\.[^.]+$/, ''),
        model: 'IMPORT',
        params: { n: parsed.n, dimension },
        n: parsed.n,
        m: parsed.edges.length / 2,
        dimension,
        torus: false,
        hyperbolic: false,
        createdAt: Date.now(),
        generationMs: performance.now() - t0,
        stats: null,
      };
      await this.addGraph(datasetId, meta, { positions, edges: parsed.edges });
      const notes = [
        parsed.removedSelfLoops && `${parsed.removedSelfLoops} self-loops`,
        parsed.removedDuplicates && `${parsed.removedDuplicates} duplicate edges`,
        parsed.skippedLines && `${parsed.skippedLines} unreadable lines`,
      ].filter(Boolean);
      this.notify('success', `Imported ${parsed.n.toLocaleString()} nodes, ${meta.m.toLocaleString()} edges.` + (notes.length ? ` Removed ${notes.join(', ')}.` : ''));
    } catch (e) {
      if ((e as Error).message !== 'Cancelled') this.notify('error', `Import failed: ${(e as Error).message}`);
    } finally {
      this.job = null;
    }
  }

  cancel() {
    this.cancelRequested = true;
    graphWorker.cancelAll();
    // Restart the computations that were queued behind the cancelled job.
    setTimeout(() => {
      for (const ds of this.datasets) for (const g of ds.graphs) if (!g.stats && !g.statsError) void this.computeStats(g.id);
    }, 0);
  }
}

export const workspace = new Workspace();
