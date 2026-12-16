<script lang="ts">
  import { workspace } from '../lib/store/workspace.svelte';
  import { columns } from '../lib/store/columns.svelte';
  import { PROPERTIES, formatNumber } from '../lib/properties';
  import { csvCell, downloadText, safeFileName } from '../lib/io/download';
  import { parseFormula, FUNCTIONS } from '../lib/formula';
  import type { GraphMeta } from '../lib/types';

  interface Props {
    onopen: () => void;
  }
  let { onopen }: Props = $props();

  const graphs = $derived(workspace.activeDataset?.graphs ?? []);

  // ------------------------------------------------------------ sorting
  let sortBy = $state<string | null>(null);
  let sortDir = $state<1 | -1>(1);

  function sortOn(id: string) {
    if (sortBy === id) sortDir = sortDir === 1 ? -1 : 1;
    else {
      sortBy = id;
      sortDir = 1;
    }
  }

  const rows = $derived.by(() => {
    const list = [...graphs];
    if (sortBy === 'label') list.sort((a, b) => sortDir * a.label.localeCompare(b.label));
    else if (sortBy) {
      const key = sortBy;
      list.sort((a, b) => {
        const va = columns.value(a, key);
        const vb = columns.value(b, key);
        if (va === undefined || Number.isNaN(va)) return 1;
        if (vb === undefined || Number.isNaN(vb)) return -1;
        return sortDir * (va - vb);
      });
    }
    return list;
  });

  // ------------------------------------------------------------ summary row (min / mean / max)
  function summary(id: string) {
    const vals = graphs.map((g) => columns.value(g, id)).filter((v): v is number => v !== undefined && Number.isFinite(v));
    if (vals.length === 0) return null;
    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    for (const v of vals) {
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
    }
    const mean = sum / vals.length;
    const sd = Math.sqrt(vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / vals.length);
    return { min, max, mean, sd };
  }

  // ------------------------------------------------------------ column menu & custom columns
  let menuOpen = $state(false);
  let editingId = $state<string | null>(null);
  let draftLabel = $state('');
  let draftFormula = $state('');
  let formulaInput = $state<HTMLInputElement>();

  const draftCheck = $derived(draftFormula.trim() ? parseFormula(draftFormula, PROPERTIES.map((p) => p.symbol)) : null);

  function startCustom(id?: string) {
    menuOpen = false;
    const existing = id ? columns.custom.find((c) => c.id === id) : undefined;
    editingId = id ?? 'new';
    draftLabel = existing?.label ?? '';
    draftFormula = existing?.formulaText ?? '';
  }

  function saveCustom() {
    if (!draftCheck?.ok) return;
    if (editingId === 'new') columns.addCustom(draftLabel || draftFormula, draftFormula);
    else if (editingId) columns.updateCustom(editingId, { label: draftLabel || draftFormula, formulaText: draftFormula });
    editingId = null;
  }

  function insertSymbol(sym: string) {
    const el = formulaInput;
    const start = el?.selectionStart ?? draftFormula.length;
    const end = el?.selectionEnd ?? draftFormula.length;
    draftFormula = draftFormula.slice(0, start) + sym + draftFormula.slice(end);
    queueMicrotask(() => {
      el?.focus();
      el?.setSelectionRange(start + sym.length, start + sym.length);
    });
  }

  function exportCsv() {
    const cols = columns.visible;
    const lines = [['Graph', 'Model', ...cols.map((c) => c.label)].map(csvCell).join(',')];
    for (const g of rows) {
      lines.push([g.label, g.model, ...cols.map((c) => columns.value(g, c.id) ?? '')].map((v) => csvCell(v as string | number)).join(','));
    }
    downloadText(lines.join('\n') + '\n', `${safeFileName(workspace.activeDataset?.name ?? 'table')}.csv`, 'text/csv');
  }

  function open(g: GraphMeta) {
    workspace.activeGraphId = g.id;
    onopen();
  }

  function onWindowClick(e: MouseEvent) {
    if (menuOpen && !(e.target as HTMLElement).closest('.columns-menu')) menuOpen = false;
  }
</script>

<svelte:window onclick={onWindowClick} />

<div class="table-view">
  <div class="bar">
    <div class="columns-menu">
      <button onclick={() => (menuOpen = !menuOpen)} aria-haspopup="menu" aria-expanded={menuOpen}>Columns ▾</button>
      {#if menuOpen}
        <div class="menu" role="menu" style="top: calc(100% + 4px); left: 0">
          <div class="menu-heading">Parameters</div>
          {#each columns.all.filter((c) => !c.custom && PROPERTIES.find((p) => p.id === c.id)?.group === 'parameter') as c (c.id)}
            <label title={c.description}><input type="checkbox" checked={columns.active.includes(c.id)} onchange={() => columns.toggle(c.id)} /> {c.label}</label>
          {/each}
          <div class="menu-heading">Properties</div>
          {#each columns.all.filter((c) => !c.custom && PROPERTIES.find((p) => p.id === c.id)?.group === 'property') as c (c.id)}
            <label title={c.description}><input type="checkbox" checked={columns.active.includes(c.id)} onchange={() => columns.toggle(c.id)} /> {c.label}</label>
          {/each}
          {#if columns.custom.length}
            <div class="menu-heading">Custom</div>
            {#each columns.custom as c (c.id)}
              <label title={c.formulaText}><input type="checkbox" checked={columns.active.includes(c.id)} onchange={() => columns.toggle(c.id)} /> {c.label}</label>
            {/each}
          {/if}
          <hr />
          <button onclick={() => startCustom()}>＋ New custom column…</button>
        </div>
      {/if}
    </div>
    <button onclick={() => startCustom()}>＋ Custom column</button>
    <div class="spacer"></div>
    <span class="muted small">{graphs.length} graph(s) · click a row to open it</span>
    <button onclick={exportCsv} disabled={graphs.length === 0}>Export CSV</button>
  </div>

  {#if editingId}
    <form class="editor panel" onsubmit={(e) => { e.preventDefault(); saveCustom(); }}>
      <div class="editor-row">
        <label>Name <input bind:value={draftLabel} placeholder="e.g. Edge density" /></label>
        <label class="grow">
          Formula
          <input
            bind:this={formulaInput}
            class="mono"
            bind:value={draftFormula}
            placeholder="e.g. 2*m / (n*(n-1))"
            spellcheck="false"
            autocomplete="off"
            aria-invalid={draftCheck ? !draftCheck.ok : false}
          />
        </label>
        <button type="submit" class="primary" disabled={!draftCheck?.ok}>{editingId === 'new' ? 'Add' : 'Save'}</button>
        <button type="button" onclick={() => (editingId = null)}>Cancel</button>
      </div>
      {#if draftCheck && !draftCheck.ok}
        <span class="error-text">{draftCheck.error} (at position {draftCheck.position + 1})</span>
      {/if}
      <div class="chips">
        {#each PROPERTIES as p (p.id)}
          <button type="button" class="chip" title={`${p.label}: ${p.description}`} onclick={() => insertSymbol(p.symbol)}>{p.symbol}</button>
        {/each}
        {#each Object.keys(FUNCTIONS) as fn (fn)}
          <button type="button" class="chip fn" onclick={() => insertSymbol(`${fn}(`)}>{fn}()</button>
        {/each}
      </div>
    </form>
  {/if}

  {#if graphs.length === 0}
    <div class="empty-state">This data set is empty.</div>
  {:else}
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th class="name sortable" onclick={() => sortOn('label')} aria-sort={sortBy === 'label' ? (sortDir === 1 ? 'ascending' : 'descending') : 'none'}>
              Graph {sortBy === 'label' ? (sortDir === 1 ? '▲' : '▼') : ''}
            </th>
            {#each columns.visible as c (c.id)}
              {@const err = c.custom ? columns.compiled.get(c.id)?.error : null}
              <th title={err ?? c.description} class:custom={c.custom} aria-sort={sortBy === c.id ? (sortDir === 1 ? 'ascending' : 'descending') : 'none'}>
                <div class="th">
                  <button class="ghost sort" onclick={() => sortOn(c.id)}>
                    {c.label} {sortBy === c.id ? (sortDir === 1 ? '▲' : '▼') : ''}
                  </button>
                  {#if c.custom}
                    <button class="ghost icon" title="Edit formula" onclick={() => startCustom(c.id)}>✎</button>
                    <button class="ghost icon danger" title="Delete column" onclick={() => columns.removeCustom(c.id)}>🗑</button>
                  {:else}
                    <button class="ghost icon" title="Hide column" onclick={() => columns.toggle(c.id)}>×</button>
                  {/if}
                </div>
                {#if err}<span class="error-text">invalid</span>{/if}
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each rows as g (g.id)}
            <tr class:active={g.id === workspace.activeGraphId} onclick={() => open(g)}>
              <th class="name" scope="row">
                <div class="name-cell">
                <input
                  type="checkbox"
                  aria-label={`Select ${g.label}`}
                  checked={workspace.selected.has(g.id)}
                  onclick={(e) => e.stopPropagation()}
                  onchange={(e) => (e.currentTarget.checked ? workspace.selected.add(g.id) : workspace.selected.delete(g.id))}
                />
                <span>{g.label}</span>
                </div>
              </th>
              {#each columns.visible as c (c.id)}
                {@const v = columns.value(g, c.id)}
                <td>
                  {#if v === undefined && !g.stats && !g.statsError}<span class="pending">…</span>{:else}{formatNumber(v, c.integer)}{/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
        {#if graphs.length > 1}
          <tfoot>
            {#each [['min', 'Min'], ['mean', 'Mean'], ['sd', 'Std. dev.'], ['max', 'Max']] as [key, label] (key)}
              <tr>
                <th class="name" scope="row">{label}</th>
                {#each columns.visible as c (c.id)}
                  {@const sm = summary(c.id)}
                  <td>{sm ? formatNumber(sm[key as 'min' | 'mean' | 'sd' | 'max']) : '–'}</td>
                {/each}
              </tr>
            {/each}
          </tfoot>
        {/if}
      </table>
    </div>
  {/if}
</div>

<style>
  .table-view {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 0.9rem;
    min-height: 100%;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .columns-menu {
    position: relative;
  }

  .spacer {
    flex: 1;
  }

  .editor {
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .editor-row {
    display: flex;
    align-items: flex-end;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .editor-row label {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.8rem;
    color: var(--text-muted);
  }

  .editor-row .grow {
    flex: 1;
    min-width: 14rem;
  }

  .mono {
    font-family: var(--mono);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }

  .chip {
    font-family: var(--mono);
    font-size: 0.78rem;
    padding: 0.1rem 0.45rem;
    background: var(--bg-input);
  }

  .chip.fn {
    color: var(--warning);
  }

  .scroll {
    overflow: auto;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }

  table {
    border-collapse: collapse;
    width: max-content;
    min-width: 100%;
    font-size: 0.88rem;
  }

  th,
  td {
    padding: 0.45rem 0.8rem;
    border-bottom: 1px solid var(--border);
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  thead th {
    position: sticky;
    top: 0;
    background: var(--bg-elev-2);
    z-index: 2;
    font-weight: 600;
    vertical-align: top;
  }

  thead th.custom {
    background: #1b2f52;
  }

  .th {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.1rem;
  }

  .sort {
    padding: 0.1rem 0.3rem;
    font-weight: 600;
  }

  .th .icon {
    opacity: 0;
    font-size: 0.8rem;
  }

  th:hover .th .icon {
    opacity: 1;
  }

  .name {
    position: sticky;
    left: 0;
    text-align: left;
    background: var(--bg-elev);
    z-index: 1;
  }

  tbody td {
    background: var(--bg-elev);
  }

  thead .name {
    z-index: 3;
    background: var(--bg-elev-2);
    cursor: pointer;
  }

  .name-cell {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 500;
    max-width: 22rem;
  }

  .name-cell span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  tbody tr {
    cursor: pointer;
  }

  tbody tr:hover td,
  tbody tr:hover th {
    background: #132849;
  }

  tbody tr.active td,
  tbody tr.active th {
    background: #16305a;
  }

  tfoot th,
  tfoot td {
    background: var(--bg-elev);
    color: var(--text-muted);
    font-size: 0.82rem;
  }

  tfoot tr:first-child th,
  tfoot tr:first-child td {
    border-top: 2px solid var(--border-strong);
  }

  .pending {
    color: var(--text-muted);
  }
</style>
