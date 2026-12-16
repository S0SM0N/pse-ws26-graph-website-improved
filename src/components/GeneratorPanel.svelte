<script lang="ts">
  import { untrack } from 'svelte';
  import ParamSpecField from './ParamSpecField.svelte';
  import NumberInput from './NumberInput.svelte';
  import { MODELS, MODEL_IDS, estimateEdges } from '../lib/models';
  import {
    cartesian, defaultSpec, fixedSpec, specFromJSON, specToJSON, specsEqual, validateSpec,
    type GenModel, type ModelSpec, type ParamSpec,
  } from '../lib/spec';
  import { parseSpecFile, toSpecFile } from '../lib/io/params';
  import { downloadText, safeFileName } from '../lib/io/download';
  import { workspace } from '../lib/store/workspace.svelte';
  import type { GraphModel } from '../lib/types';

  interface Props {
    model: GraphModel;
    onmodelchange: (m: GraphModel) => void;
  }
  let { model, onmodelchange }: Props = $props();

  const STORAGE_KEY = 'iceberg.spec.v2';

  // ---------------------------------------------------------------- draft specs (per model, persisted)

  function loadDrafts(): Record<GenModel, ModelSpec> {
    let saved: Record<string, unknown> = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    } catch {
      /* ignore corrupt storage */
    }
    return Object.fromEntries(MODEL_IDS.map((id) => [id, saved[id] ? specFromJSON(id, saved[id]) : defaultSpec(id)])) as Record<GenModel, ModelSpec>;
  }

  let drafts = $state(loadDrafts());

  $effect(() => {
    const snap = $state.snapshot(drafts) as Record<GenModel, ModelSpec>;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(MODEL_IDS.map((id) => [id, specToJSON(snap[id])]))));
  });

  const genModel = $derived(model === 'IMPORT' ? null : (model as GenModel));
  const def = $derived(genModel ? MODELS[genModel] : null);
  const draft = $derived(genModel ? drafts[genModel] : null);

  // When the data set or model changes, show the spec that is applied there (if any).
  let syncedFor = '';
  $effect(() => {
    const key = `${workspace.activeDatasetId}|${genModel}`;
    if (!genModel || !workspace.loaded || key === syncedFor) return;
    syncedFor = key;
    untrack(() => {
      const applied = workspace.appliedSpec(workspace.activeDatasetId, genModel);
      if (applied) drafts[genModel] = applied;
    });
  });

  // ---------------------------------------------------------------- derived state

  const snapshot = $derived(draft ? ($state.snapshot(draft) as ModelSpec) : null);
  const validation = $derived(genModel && snapshot ? validateSpec(genModel, snapshot) : null);
  const valid = $derived(!!validation && Object.keys(validation.errors).length === 0 && !validation.global);
  const applied = $derived(genModel ? workspace.appliedSpec(workspace.activeDatasetId, genModel) : undefined);
  const dirty = $derived(!!snapshot && !specsEqual(snapshot, applied));
  const plan = $derived(valid && genModel && snapshot ? workspace.plan(workspace.activeDatasetId, genModel, snapshot) : null);
  const changes = $derived(plan ? plan.create.length + plan.remove.length : 0);
  const otherModelGraphs = $derived(workspace.activeDataset?.graphs.filter((g) => g.model !== genModel).length ?? 0);

  const maxEdges = $derived.by(() => {
    if (!valid || !genModel || !snapshot) return 0;
    let max = 0;
    for (const v of cartesian(genModel, snapshot)) max = Math.max(max, estimateEdges(genModel, v));
    return max;
  });

  // ---------------------------------------------------------------- actions

  function setParam(key: string, spec: ParamSpec) {
    if (genModel) drafts[genModel].params[key] = spec;
  }

  function setRandom(key: string, on: boolean) {
    if (!genModel) return;
    const seeds = drafts[genModel].randomSeeds.filter((k) => k !== key);
    drafts[genModel].randomSeeds = on ? [...seeds, key] : seeds;
  }

  async function generate(resample = false) {
    if (!genModel || !snapshot || !valid || workspace.job) return;
    if (maxEdges > 20_000_000 && !confirm(`The largest graph will have roughly ${Math.round(maxEdges / 1e6)} million edges, which may exhaust browser memory. Continue?`)) return;
    if (resample && !confirm(`Regenerate all ${plan?.combos.length ?? 0} ${genModel} graphs of this data set with new random seeds?`)) return;
    await workspace.apply(genModel, snapshot, { resample });
  }

  function reset() {
    if (genModel) drafts[genModel] = defaultSpec(genModel);
  }

  function revert() {
    if (genModel && applied) drafts[genModel] = applied;
  }

  const activeSameModel = $derived(workspace.activeGraph?.model === genModel ? workspace.activeGraph : null);

  function loadFromActive() {
    if (!genModel || !activeSameModel) return;
    drafts[genModel] = fixedSpec(genModel, $state.snapshot(activeSameModel.params));
  }

  // ---------------------------------------------------------------- parameter files

  let paramInput = $state<HTMLInputElement>();

  function exportParams() {
    if (!genModel || !snapshot) return;
    const name = workspace.activeDataset?.name ?? genModel.toLowerCase();
    downloadText(JSON.stringify(toSpecFile(genModel, snapshot), null, 2), `${safeFileName(name)}.${genModel.toLowerCase()}.params.json`, 'application/json');
  }

  async function importParams(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const parsed = parseSpecFile(JSON.parse(await file.text()), genModel ?? 'GIRG');
      drafts[parsed.model] = parsed.spec;
      if (parsed.model !== model) onmodelchange(parsed.model);
      workspace.notify(parsed.count ? 'success' : 'error', parsed.count ? `Loaded parameters from ${file.name} – press Generate to apply.` : `${file.name} contains no known parameters.`);
    } catch (err) {
      workspace.notify('error', `Could not read ${file.name}: ${(err as Error).message}`);
    }
  }

  // ---------------------------------------------------------------- import mode

  let importFile = $state<File | null>(null);
  let importDim = $state<2 | 3>(2);
  let importLabel = $state('');
</script>

<aside class="panel-col">
  <div class="model-tabs" role="tablist" aria-label="Graph model">
    {#each [...MODEL_IDS, 'IMPORT'] as id (id)}
      <button role="tab" aria-selected={model === id} class:active={model === id} onclick={() => onmodelchange(id as GraphModel)}>
        {id === 'IMPORT' ? 'Import' : id}
      </button>
    {/each}
  </div>

  {#if def && draft && genModel && validation}
    <div class="scroll">
      <h3>{def.name}</h3>
      <p class="muted small desc">{def.description}</p>
      <p class="muted small desc">
        Give each parameter a single value or a range. <b>Generate</b> makes the {genModel} graphs of the data set
        “{workspace.activeDataset?.name}” match all combinations – unchanged ones are kept.
      </p>

      <form class="fields" onsubmit={(e) => { e.preventDefault(); void generate(); }}>
        {#each def.params as p (p.key)}
          <ParamSpecField
            def={p}
            spec={draft.params[p.key]}
            random={draft.randomSeeds.includes(p.key)}
            error={validation.errors[p.key]}
            onchange={(s) => setParam(p.key, s)}
            onrandom={(on) => setRandom(p.key, on)}
          />
        {/each}

        <div class="reps">
          <label for="reps">Repetitions per combination</label>
          <NumberInput id="reps" value={draft.repetitions} onvalue={(v) => genModel && (drafts[genModel].repetitions = v)} min={1} max={100} step={1} aria-invalid={!!validation.errors.__repetitions} />
        </div>
        {#if validation.errors.__repetitions}<span class="error-text">{validation.errors.__repetitions}</span>{/if}

        <div class="summary">
          {#if valid && plan}
            <div class="total">
              <b>{validation.combinations.toLocaleString()}</b> combination{validation.combinations === 1 ? '' : 's'}
              {#if draft.repetitions > 1}× {draft.repetitions} = <b>{plan.combos.length.toLocaleString()}</b> graphs{/if}
            </div>
            <div class="diff">
              <span class="add">+{plan.create.length} new</span>
              <span class="keep">{plan.keep.length} kept</span>
              <span class="del">−{plan.remove.length} removed</span>
            </div>
            {#if otherModelGraphs}<div class="muted small">{otherModelGraphs} graph(s) of other models stay untouched.</div>{/if}
            {#if maxEdges > 5_000_000}<div class="warning small">Largest graph ≈ {(maxEdges / 1e6).toFixed(1)} M edges – may be slow.</div>{/if}
          {:else if validation.global}
            <span class="error-text">{validation.global}</span>
          {:else}
            <span class="error-text">Please fix the highlighted parameters.</span>
          {/if}
        </div>

        <button type="submit" class="primary generate" disabled={!valid || !!workspace.job || (changes === 0 && !dirty)}>
          {#if workspace.job}
            <span class="spinner"></span> Working…
          {:else if changes === 0 && !dirty}
            ✓ Up to date
          {:else if changes === 0}
            Apply
          {:else}
            Generate ({plan ? `+${plan.create.length}` : ''}{plan?.remove.length ? ` / −${plan.remove.length}` : ''})
          {/if}
        </button>
        {#if dirty && applied}
          <button type="button" class="link" onclick={revert}>Discard changes (back to applied parameters)</button>
        {/if}
      </form>

      <div class="secondary">
        <button onclick={() => generate(true)} disabled={!valid || !!workspace.job || !plan?.combos.length} title="Regenerate every graph of this spec with new random seeds">Resample all</button>
        <button onclick={reset}>Reset to defaults</button>
        <button onclick={() => paramInput?.click()}>Import params</button>
        <button onclick={exportParams}>Export params</button>
        <button class="wide" onclick={loadFromActive} disabled={!activeSameModel} title="Fix all parameters and seeds to those of the graph shown on the right">
          Use parameters of current graph
        </button>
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
      <form class="fields" onsubmit={(e) => { e.preventDefault(); if (importFile) void workspace.importFile(importFile, importDim, importLabel); }}>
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
          <input id="import-label" placeholder="file name" bind:value={importLabel} />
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
  .reps label {
    font-size: 0.85rem;
    font-weight: 600;
  }

  .reps {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--border);
  }

  .reps :global(input) {
    width: 5rem;
  }

  .summary {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.88rem;
  }

  .diff {
    display: flex;
    gap: 0.75rem;
    font-size: 0.82rem;
    font-variant-numeric: tabular-nums;
  }

  .add {
    color: var(--success);
  }

  .keep {
    color: var(--text-muted);
  }

  .del {
    color: var(--danger);
  }

  .warning {
    color: var(--warning);
  }

  .generate {
    padding: 0.65rem;
    font-size: 1rem;
  }

  .link {
    background: none;
    border: none;
    color: var(--accent);
    font-size: 0.8rem;
    padding: 0;
    text-align: left;
    white-space: normal;
  }

  .link:hover:not(:disabled) {
    background: none;
    text-decoration: underline;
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

  .secondary .wide {
    grid-column: span 2;
  }
</style>
