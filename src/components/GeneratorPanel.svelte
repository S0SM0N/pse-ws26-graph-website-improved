<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import {
    MODELS, MODEL_IDS, defaultParams, estimateEdges, validateParams, type ModelDef, type ParamDef,
  } from '../lib/models';
  import { parseParameterFile, toParameterFile } from '../lib/io/params';
  import { downloadText, safeFileName } from '../lib/io/download';
  import { workspace } from '../lib/store/workspace.svelte';
  import type { GraphModel, ParamValues } from '../lib/types';

  interface Props {
    model: GraphModel;
    onmodelchange: (m: GraphModel) => void;
  }
  let { model, onmodelchange }: Props = $props();

  type GenModel = ModelDef['id'];
  const STORAGE_KEY = 'iceberg.form.v1';

  // ---------------------------------------------------------------- form state (per model, persisted)

  function loadForm(): Record<GenModel, ParamValues> {
    const base = Object.fromEntries(MODEL_IDS.map((id) => [id, defaultParams(id)])) as Record<GenModel, ParamValues>;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      for (const id of MODEL_IDS) {
        if (saved[id]) {
          const parsed = parseParameterFile({ format: 'iceberg-params', version: 1, model: id, params: saved[id] }, id);
          base[id] = { ...base[id], ...parsed.params } as ParamValues;
        }
      }
    } catch {
      /* ignore */
    }
    return base;
  }

  let forms = $state(loadForm());
  const randomSeeds = Object.fromEntries(
    MODEL_IDS.map((id) => [id, new SvelteSet(MODELS[id].params.filter((p) => p.kind === 'seed').map((p) => p.key))]),
  ) as Record<GenModel, SvelteSet<string>>;

  $effect(() => {
    const snapshot = $state.snapshot(forms) as Record<GenModel, ParamValues>;
    const serialisable = Object.fromEntries(MODEL_IDS.map((id) => [id, toParameterFile(id, snapshot[id]).params]));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serialisable));
  });

  const genModel = $derived(model === 'IMPORT' ? null : (model as GenModel));
  const def = $derived(genModel ? MODELS[genModel] : null);
  const values = $derived(genModel ? forms[genModel] : null);
  const errors = $derived(genModel && values ? validateParams(genModel, values) : {});
  const hasErrors = $derived(Object.keys(errors).length > 0);

  let label = $state('');
  let advancedOpen = $state(false);
  let sweepEnabled = $state(false);
  let sweepKey = $state('n');
  let sweepFrom = $state(1000);
  let sweepTo = $state(10000);
  let sweepSteps = $state(5);
  let repetitions = $state(1);

  const sweepable = $derived(def?.params.filter((p) => p.kind === 'int' || p.kind === 'float') ?? []);
  $effect(() => {
    if (sweepable.length && !sweepable.some((p) => p.key === sweepKey)) sweepKey = sweepable[0].key;
  });

  const sweepError = $derived.by(() => {
    if (!sweepEnabled || !genModel || !values) return null;
    const p = sweepable.find((x) => x.key === sweepKey);
    if (!p) return 'Choose a parameter.';
    if (!Number.isInteger(sweepSteps) || sweepSteps < 2 || sweepSteps > 200) return 'Steps must be an integer between 2 and 200.';
    for (const v of [sweepFrom, sweepTo]) {
      const e = validateParams(genModel, { ...values, [sweepKey]: v })[sweepKey];
      if (e) return `${p.label}: ${e}`;
    }
    return null;
  });

  const repError = $derived(!Number.isInteger(repetitions) || repetitions < 1 || repetitions > 100 ? 'Repetitions must be 1–100.' : null);
  const totalGraphs = $derived((sweepEnabled ? sweepSteps : 1) * (repetitions || 1));

  const edgeEstimate = $derived.by(() => {
    if (!genModel || !values || hasErrors) return 0;
    if (sweepEnabled && !sweepError) {
      return Math.max(
        estimateEdges(genModel, { ...values, [sweepKey]: sweepFrom }),
        estimateEdges(genModel, { ...values, [sweepKey]: sweepTo }),
      );
    }
    return estimateEdges(genModel, values);
  });

  const canGenerate = $derived(!!genModel && !hasErrors && !workspace.job && !(sweepEnabled && sweepError) && !repError);

  async function generate() {
    if (!genModel || !values || !canGenerate) return;
    if (edgeEstimate > 20_000_000 && !confirm(`This will create roughly ${Math.round(edgeEstimate / 1e6)} million edges per graph, which may exhaust browser memory. Continue?`)) return;
    await workspace.generate(genModel, $state.snapshot(values) as ParamValues, randomSeeds[genModel], {
      sweep: sweepEnabled ? { key: sweepKey, from: sweepFrom, to: sweepTo, steps: sweepSteps } : undefined,
      repetitions,
      label,
    });
  }

  function reset() {
    if (genModel) forms[genModel] = defaultParams(genModel);
  }

  const activeSameModel = $derived(workspace.activeGraph?.model === genModel ? workspace.activeGraph : null);

  function loadFromActive() {
    if (!genModel || !activeSameModel) return;
    forms[genModel] = { ...defaultParams(genModel), ...$state.snapshot(activeSameModel.params) } as ParamValues;
    // Exact reproduction: use the stored seeds instead of random ones.
    randomSeeds[genModel].clear();
  }

  // ---------------------------------------------------------------- parameter files

  let paramInput = $state<HTMLInputElement>();

  function exportParams() {
    if (!genModel || !values) return;
    const file = toParameterFile(genModel, $state.snapshot(values) as ParamValues);
    downloadText(JSON.stringify(file, null, 2), `${safeFileName(label || genModel.toLowerCase())}.params.json`, 'application/json');
  }

  async function importParams(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const parsed = parseParameterFile(JSON.parse(await file.text()), genModel ?? 'GIRG');
      forms[parsed.model] = { ...forms[parsed.model], ...parsed.params } as ParamValues;
      randomSeeds[parsed.model].clear();
      if (parsed.model !== model) onmodelchange(parsed.model);
      const n = Object.keys(parsed.params).length;
      workspace.notify(n ? 'success' : 'error', n ? `Loaded ${n} parameter(s) from ${file.name}.` : `${file.name} contains no known parameters.`);
    } catch (err) {
      workspace.notify('error', `Could not read ${file.name}: ${(err as Error).message}`);
    }
  }

  // ---------------------------------------------------------------- import mode

  let importFile = $state<File | null>(null);
  let importDim = $state<2 | 3>(2);

  function setInfinity(p: ParamDef, on: boolean) {
    if (!genModel) return;
    forms[genModel][p.key] = on ? Infinity : Math.max(2, (p.min ?? 0) + 1);
  }

  function setNumber(key: string, raw: string) {
    if (!genModel) return;
    forms[genModel][key] = raw.trim() === '' ? NaN : Number(raw);
  }

  const numberValue = (v: number | boolean | undefined) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
</script>

<aside class="panel-col">
  <div class="model-tabs" role="tablist" aria-label="Graph model">
    {#each [...MODEL_IDS, 'IMPORT'] as id (id)}
      <button role="tab" aria-selected={model === id} class:active={model === id} onclick={() => onmodelchange(id as GraphModel)}>
        {id === 'IMPORT' ? 'Import' : id}
      </button>
    {/each}
  </div>

  {#if def && values && genModel}
    <div class="scroll">
      <h3>{def.name}</h3>
      <p class="muted small desc">{def.description}</p>

      <form class="fields" onsubmit={(e) => { e.preventDefault(); void generate(); }}>
        {#each def.params as p (p.key)}
          {@const err = errors[p.key]}
          {@const isRandom = p.kind === 'seed' && randomSeeds[genModel].has(p.key)}
          {#if p.kind === 'bool'}
            <label class="check" title={p.help}>
              <input type="checkbox" checked={values[p.key] as boolean} onchange={(e) => (forms[genModel][p.key] = e.currentTarget.checked)} />
              {p.label}
            </label>
          {:else}
            <div class="field" title={p.help}>
              <div class="field-head">
                <label for={`p-${p.key}`}>{p.label} <span class="sym">{p.symbol}</span></label>
                {#if p.allowInfinity}
                  <label class="inline"><input type="checkbox" checked={values[p.key] === Infinity} onchange={(e) => setInfinity(p, e.currentTarget.checked)} /> ∞</label>
                {/if}
                {#if p.kind === 'seed'}
                  <label class="inline">
                    <input type="checkbox" checked={isRandom} onchange={(e) => (e.currentTarget.checked ? randomSeeds[genModel].add(p.key) : randomSeeds[genModel].delete(p.key))} />
                    random
                  </label>
                {/if}
              </div>
              {#if p.allowInfinity && values[p.key] === Infinity}
                <input id={`p-${p.key}`} value="∞ (threshold model)" disabled />
              {:else}
                <input
                  id={`p-${p.key}`}
                  type="number"
                  inputmode="decimal"
                  step={p.kind === 'float' ? (p.step ?? 'any') : 1}
                  min={p.min}
                  max={p.max}
                  disabled={isRandom}
                  placeholder={isRandom ? 'random' : ''}
                  value={isRandom ? '' : numberValue(values[p.key])}
                  oninput={(e) => setNumber(p.key, e.currentTarget.value)}
                  aria-invalid={!!err && !isRandom}
                  aria-describedby={err ? `e-${p.key}` : undefined}
                />
              {/if}
              {#if err && !isRandom}<span class="error-text" id={`e-${p.key}`}>{err}</span>{/if}
            </div>
          {/if}
        {/each}

        <div class="field">
          <label for="graph-label">Name <span class="muted small">(optional)</span></label>
          <input id="graph-label" placeholder="auto" bind:value={label} />
        </div>

        <details bind:open={advancedOpen}>
          <summary>Series &amp; repetitions</summary>
          <label class="check"><input type="checkbox" bind:checked={sweepEnabled} /> Sweep a parameter</label>
          {#if sweepEnabled}
            <div class="sweep">
              <select bind:value={sweepKey} aria-label="Parameter to sweep">
                {#each sweepable as p (p.key)}<option value={p.key}>{p.label}</option>{/each}
              </select>
              <div class="row3">
                <label>from <input type="number" step="any" bind:value={sweepFrom} /></label>
                <label>to <input type="number" step="any" bind:value={sweepTo} /></label>
                <label>steps <input type="number" min="2" max="200" bind:value={sweepSteps} /></label>
              </div>
              {#if sweepError}<span class="error-text">{sweepError}</span>{/if}
            </div>
          {/if}
          <label class="reps">Repetitions per setting <input type="number" min="1" max="100" bind:value={repetitions} /></label>
          {#if repError}<span class="error-text">{repError}</span>{/if}
          <p class="muted small">Random seeds are re-drawn for every graph, so repetitions give independent samples.</p>
        </details>

        {#if edgeEstimate > 5_000_000}
          <p class="warning small">≈ {(edgeEstimate / 1e6).toFixed(1)} M edges expected – generation and drawing may be slow.</p>
        {/if}

        <button type="submit" class="primary generate" disabled={!canGenerate}>
          {#if workspace.job}<span class="spinner"></span> Working…{:else}Generate{totalGraphs > 1 ? ` ${totalGraphs} graphs` : ''}{/if}
        </button>
      </form>

      <div class="secondary">
        <button onclick={() => paramInput?.click()}>Import params</button>
        <button onclick={exportParams} disabled={hasErrors}>Export params</button>
        <button onclick={reset}>Reset</button>
        <button onclick={loadFromActive} disabled={!activeSameModel} title="Copy the exact parameters and seeds of the graph shown on the right">Use current graph</button>
        <input bind:this={paramInput} type="file" accept=".json,application/json" hidden onchange={importParams} />
      </div>
    </div>
  {:else}
    <div class="scroll">
      <h3>Import external graph</h3>
      <p class="muted small desc">
        Edge list with one edge per line (<code>u v</code>, separated by whitespace, comma or semicolon). Comments start with
        <code>#</code> or <code>%</code>. Node ids may be arbitrary; self-loops and duplicate edges are removed. A layout is computed with WEmbed.
      </p>
      <form class="fields" onsubmit={(e) => { e.preventDefault(); if (importFile) void workspace.importFile(importFile, importDim, label); }}>
        <div class="field">
          <label for="import-file">File</label>
          <input id="import-file" type="file" accept=".txt,.edges,.edgelist,.el,.csv,.tsv,.mtx" onchange={(e) => (importFile = e.currentTarget.files?.[0] ?? null)} />
        </div>
        <div class="field">
          <label for="import-dim">Layout dimension</label>
          <select id="import-dim" bind:value={importDim}>
            <option value={2}>2D</option>
            <option value={3}>3D</option>
          </select>
        </div>
        <div class="field">
          <label for="import-label">Name <span class="muted small">(optional)</span></label>
          <input id="import-label" placeholder="file name" bind:value={label} />
        </div>
        <button type="submit" class="primary generate" disabled={!importFile || !!workspace.job}>
          {#if workspace.job}<span class="spinner"></span> Working…{:else}Import{/if}
        </button>
      </form>
    </div>
  {/if}
</aside>

<style>
  .panel-col {
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--bg-elev);
    border-right: 1px solid var(--border);
  }

  .model-tabs {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    border-bottom: 1px solid var(--border);
  }

  .model-tabs button {
    border: none;
    border-radius: 0;
    background: transparent;
    padding: 0.7rem 0.2rem;
    font-weight: 700;
    font-size: 0.85rem;
    color: var(--text-muted);
    border-bottom: 2px solid transparent;
  }

  .model-tabs button.active {
    color: var(--text);
    border-bottom-color: var(--accent);
    background: var(--bg-elev-2);
  }

  .scroll {
    overflow-y: auto;
    overflow-x: hidden;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  h3 {
    font-size: 1.05rem;
  }

  .desc {
    margin: 0;
  }

  .fields {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .field > label,
  .field-head > label:first-child {
    font-size: 0.85rem;
    font-weight: 600;
  }

  .field-head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .field-head > label:first-child {
    flex: 1;
  }

  .sym {
    font-family: var(--mono);
    font-weight: 400;
    font-size: 0.78rem;
    color: var(--text-muted);
  }

  .inline,
  .check {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.82rem;
    cursor: pointer;
  }

  .check {
    font-size: 0.88rem;
  }

  details {
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    padding: 0.5rem 0.65rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  details[open] {
    padding-bottom: 0.65rem;
  }

  details > :not(summary) {
    margin-top: 0.5rem;
  }

  summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 0.88rem;
  }

  .sweep {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .row3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.35rem;
  }

  .row3 input,
  .sweep select {
    width: 100%;
  }

  .row3 label,
  .reps {
    display: flex;
    flex-direction: column;
    font-size: 0.78rem;
    color: var(--text-muted);
    gap: 0.15rem;
  }

  .reps input {
    width: 6rem;
  }

  details p {
    margin: 0.4rem 0 0;
  }

  .warning {
    color: var(--warning);
    margin: 0;
  }

  .generate {
    padding: 0.65rem;
    font-size: 1rem;
  }

  .secondary {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.4rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--border);
  }

  .secondary button {
    font-size: 0.82rem;
    padding: 0.35rem 0.4rem;
  }
</style>
