<script lang="ts">
  import { onMount } from 'svelte';
  import type { Data, Layout } from 'plotly.js-dist-min';
  import { workspace } from '../lib/store/workspace.svelte';
  import { columns } from '../lib/store/columns.svelte';
  import type { GraphMeta } from '../lib/types';

  type Mode = 'scatter' | 'degree';
  let mode = $state<Mode>('scatter');
  let xId = $state('n');
  let yId = $state('averageDegree');
  let logX = $state(false);
  let logY = $state(false);
  let ccdf = $state(true);
  let onlySelected = $state(false);

  let el: HTMLDivElement;
  let Plotly: typeof import('plotly.js-dist-min') | null = $state.raw(null);
  let loadError = $state<string | null>(null);

  onMount(() => {
    import('plotly.js-dist-min')
      .then((m) => (Plotly = (m as unknown as { default: typeof import('plotly.js-dist-min') }).default ?? m))
      .catch((e) => (loadError = (e as Error).message));
    return () => Plotly?.purge(el);
  });

  const all = $derived(workspace.activeDataset?.graphs ?? []);
  const graphs = $derived(onlySelected ? all.filter((g) => workspace.selected.has(g.id)) : all);
  const colLabel = (id: string) => columns.all.find((c) => c.id === id)?.label ?? id;

  const MODEL_COLORS: Record<string, string> = { RGG: '#3ecf8e', GIRG: '#4f8cff', HRG: '#f5b544', IMPORT: '#ff6b6b' };
  const PALETTE = ['#4f8cff', '#3ecf8e', '#f5b544', '#ff6b6b', '#b18cff', '#4fd1ff', '#ff9ad5', '#c7d36f'];

  function scatterTraces(list: GraphMeta[]): Data[] {
    const byModel = new Map<string, GraphMeta[]>();
    for (const g of list) byModel.set(g.model, [...(byModel.get(g.model) ?? []), g]);
    return [...byModel.entries()].map(([model, gs]) => {
      const pts = gs
        .map((g) => ({ g, x: columns.value(g, xId), y: columns.value(g, yId) }))
        .filter((p) => p.x !== undefined && p.y !== undefined && Number.isFinite(p.x) && Number.isFinite(p.y))
        .sort((a, b) => a.x! - b.x!);
      return {
        type: 'scatter',
        mode: 'markers',
        name: model,
        x: pts.map((p) => p.x!),
        y: pts.map((p) => p.y!),
        text: pts.map((p) => p.g.label),
        customdata: pts.map((p) => p.g.id),
        hovertemplate: '%{text}<br>x = %{x}<br>y = %{y}<extra></extra>',
        marker: { size: 9, color: MODEL_COLORS[model], line: { width: 1, color: '#08152b' } },
      } as Data;
    });
  }

  function degreeTraces(list: GraphMeta[]): Data[] {
    return list
      .filter((g) => g.stats)
      .slice(0, 12)
      .map((g, i) => {
        const hist = g.stats!.degreeHistogram.filter(([d]) => d > 0);
        const n = g.stats!.n;
        let x: number[];
        let y: number[];
        if (ccdf) {
          // P(deg >= k)
          let remaining = g.stats!.degreeHistogram.filter(([d]) => d > 0).reduce((s, [, c]) => s + c, 0);
          x = [];
          y = [];
          for (const [d, c] of hist) {
            x.push(d);
            y.push(remaining / n);
            remaining -= c;
          }
        } else {
          x = hist.map(([d]) => d);
          y = hist.map(([, c]) => c / n);
        }
        return {
          type: 'scatter',
          mode: ccdf ? 'lines+markers' : 'markers',
          name: g.label,
          x,
          y,
          marker: { size: 5, color: PALETTE[i % PALETTE.length] },
          line: { width: 1.5, color: PALETTE[i % PALETTE.length] },
        } as Data;
      });
  }

  const traces = $derived(mode === 'scatter' ? scatterTraces(graphs) : degreeTraces(graphs));
  const pendingStats = $derived(graphs.filter((g) => !g.stats && !g.statsError).length);

  $effect(() => {
    if (!Plotly || !el) return;
    const axis = (title: string, log: boolean) => ({
      title: { text: title },
      type: log ? 'log' : 'linear',
      gridcolor: '#1d3560',
      zerolinecolor: '#2d4f86',
      color: '#93a3bd',
    });
    const layout: Partial<Layout> = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: '#061024',
      font: { color: '#e3e9f3', family: 'system-ui, sans-serif' },
      margin: { t: 30, r: 20, b: 55, l: 70 },
      legend: { orientation: 'h', y: -0.18 },
      hovermode: 'closest',
      xaxis: mode === 'scatter' ? axis(colLabel(xId), logX) : axis('Degree k', true),
      yaxis: mode === 'scatter' ? axis(colLabel(yId), logY) : axis(ccdf ? 'P(deg ≥ k)' : 'P(deg = k)', true),
    } as Partial<Layout>;
    void Plotly.react(el, traces, layout, { responsive: true, displaylogo: false, toImageButtonOptions: { format: 'svg' } });
  });

  function onPlotClick(e: Event) {
    const pt = (e as unknown as { points?: { customdata?: string }[] }).points?.[0];
    if (pt?.customdata) workspace.activeGraphId = pt.customdata;
  }

  $effect(() => {
    if (!Plotly || !el) return;
    const node = el as HTMLDivElement & { on?: (ev: string, cb: (e: Event) => void) => void; removeAllListeners?: (ev: string) => void };
    node.on?.('plotly_click', onPlotClick);
    return () => node.removeAllListeners?.('plotly_click');
  });
</script>

<div class="plot-view">
  <div class="bar">
    <div class="tabs">
      <button class:active={mode === 'scatter'} onclick={() => (mode = 'scatter')}>Property vs. property</button>
      <button class:active={mode === 'degree'} onclick={() => (mode = 'degree')}>Degree distribution</button>
    </div>
    {#if mode === 'scatter'}
      <label>x <select bind:value={xId}>{#each columns.all as c (c.id)}<option value={c.id}>{c.label}</option>{/each}</select></label>
      <label class="check"><input type="checkbox" bind:checked={logX} /> log</label>
      <label>y <select bind:value={yId}>{#each columns.all as c (c.id)}<option value={c.id}>{c.label}</option>{/each}</select></label>
      <label class="check"><input type="checkbox" bind:checked={logY} /> log</label>
    {:else}
      <label class="check"><input type="checkbox" bind:checked={ccdf} /> cumulative (CCDF)</label>
    {/if}
    <label class="check"><input type="checkbox" bind:checked={onlySelected} /> selected graphs only</label>
  </div>

  {#if loadError}
    <p class="error-text">Could not load the plotting library: {loadError}</p>
  {:else if graphs.length === 0}
    <div class="empty-state">{onlySelected ? 'No graphs selected.' : 'This data set is empty.'}</div>
  {/if}
  <div class="plot" bind:this={el} class:hidden={graphs.length === 0}></div>
  <p class="muted small note">
    {#if pendingStats}<span class="spinner"></span> Waiting for properties of {pendingStats} graph(s)… ·{/if}
    {mode === 'scatter' ? 'Click a point to select that graph.' : graphs.length > 12 ? 'Showing the first 12 graphs.' : ''}
  </p>
</div>

<style>
  .plot-view {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.9rem;
    height: 100%;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }

  .tabs {
    display: flex;
    gap: 0.2rem;
    background: var(--bg-input);
    padding: 0.2rem;
    border-radius: var(--radius);
  }

  .tabs button {
    background: transparent;
    border: none;
    color: var(--text-muted);
    font-weight: 600;
  }

  .tabs button.active {
    background: var(--bg-elev-2);
    color: var(--text);
  }

  label {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.88rem;
  }

  .check {
    cursor: pointer;
  }

  .plot {
    flex: 1;
    min-height: 360px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
  }

  .hidden {
    display: none;
  }

  .note {
    margin: 0;
  }
</style>
