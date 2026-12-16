<script lang="ts">
  import GraphCanvas, { type DisplaySettings } from './GraphCanvas.svelte';
  import { workspace } from '../lib/store/workspace.svelte';
  import { MODELS, formatParam } from '../lib/models';
  import { formatNumber } from '../lib/properties';
  import { safeFileName } from '../lib/io/download';
  import type { GraphData } from '../lib/types';

  const meta = $derived(workspace.activeGraph);
  let data = $state.raw<GraphData | null>(null);
  let loading = $state(false);
  let loadError = $state<string | null>(null);

  let wrapper: HTMLDivElement;
  let canvas = $state<GraphCanvas>();
  let infoOpen = $state(true);

  const LARGE_EDGES = 2_000_000;
  let settings = $state<DisplaySettings>({ nodeSize: 4, showEdges: true, edgeOpacity: 0.35, colorByDegree: true, showBounds: true });

  // Load the payload of the active graph; ignore stale responses when the user clicks quickly.
  let token = 0;
  $effect(() => {
    const id = meta?.id;
    const t = ++token;
    data = null;
    loadError = null;
    if (!id) return;
    loading = true;
    workspace
      .getData(id)
      .then((d) => {
        if (t !== token) return;
        if (!d) loadError = 'Graph data is no longer available.';
        else {
          if (meta && meta.m > LARGE_EDGES) settings.showEdges = false;
          data = d;
        }
      })
      .catch((e) => t === token && (loadError = (e as Error).message))
      .finally(() => t === token && (loading = false));
  });

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrapper.requestFullscreen();
  }

  function saveImage() {
    const url = canvas?.screenshot();
    if (!url || !meta) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFileName(meta.label)}.png`;
    a.click();
  }

  const s = $derived(meta?.stats);
  const paramDefs = $derived(meta && meta.model !== 'IMPORT' ? MODELS[meta.model].params : []);
</script>

<div class="graph-view" bind:this={wrapper}>
  {#if !meta}
    <div class="empty-state">
      <div>
        <p>No graph selected.</p>
        <p class="small">Generate one with the panel on the left or pick a graph from the list.</p>
      </div>
    </div>
  {:else}
    {#if data}
      <GraphCanvas bind:this={canvas} {meta} {data} {settings} />
    {/if}
    {#if loading}
      <div class="empty-state overlay"><span><span class="spinner"></span> Loading graph…</span></div>
    {:else if loadError}
      <div class="empty-state overlay error-text">{loadError}</div>
    {/if}

    <div class="hud top-left">
      <strong class="title">{meta.label}</strong>
      <span class="muted small">
        {meta.n.toLocaleString()} nodes · {meta.m.toLocaleString()} edges
        {#if meta.dimension > 3} · showing 3 of {meta.dimension} dimensions{/if}
        {#if meta.dimension === 1 && meta.torus} · 1D torus drawn as circle{/if}
      </span>
      <span class="muted small hint">{meta.dimension >= 3 ? 'Drag: rotate · Right-drag: pan · Wheel: zoom' : 'Drag: pan · Wheel: zoom'}</span>
    </div>

    <div class="hud top-right controls">
      <button class="icon" title="Reset view" onclick={() => canvas?.resetView()}>⟲</button>
      <button class="icon" title="Save as PNG" onclick={saveImage}>⤓</button>
      <button class="icon" title="Fullscreen" onclick={toggleFullscreen}>⛶</button>
      <button class="icon" title="Toggle details" aria-pressed={infoOpen} onclick={() => (infoOpen = !infoOpen)}>ⓘ</button>
    </div>

    {#if infoOpen}
      <div class="hud info panel">
        <section>
          <h4>Display</h4>
          <label>Node size <input type="range" min="1" max="14" step="0.5" bind:value={settings.nodeSize} /></label>
          <label>Edge opacity <input type="range" min="0.02" max="1" step="0.01" bind:value={settings.edgeOpacity} disabled={!settings.showEdges} /></label>
          <label class="check"><input type="checkbox" bind:checked={settings.showEdges} /> Show edges</label>
          {#if meta.m > LARGE_EDGES && settings.showEdges}<span class="small warn">Many edges – rendering may be slow.</span>{/if}
          <label class="check"><input type="checkbox" bind:checked={settings.colorByDegree} /> Colour by degree</label>
          <label class="check"><input type="checkbox" bind:checked={settings.showBounds} /> Show ground space</label>
          {#if settings.colorByDegree}
            <div class="legend small muted"><span>low</span><span class="bar"></span><span>high degree</span></div>
          {/if}
        </section>

        <section>
          <h4>Properties</h4>
          {#if s}
            <dl>
              <dt>Avg. degree</dt><dd>{formatNumber(s.averageDegree)}</dd>
              <dt>Min / max degree</dt><dd>{s.minDegree} / {s.maxDegree.toLocaleString()}</dd>
              <dt>Components</dt><dd>{s.components.toLocaleString()}</dd>
              <dt>Largest comp.</dt><dd>{s.largestComponent.toLocaleString()} ({formatNumber((100 * s.largestComponent) / Math.max(1, s.n))} %)</dd>
              <dt>Diameter (LCC)</dt><dd>{s.diameter}</dd>
              <dt>Triangles</dt><dd>{s.triangles.toLocaleString()}</dd>
              <dt>Clustering</dt><dd>{formatNumber(s.clustering)}</dd>
              <dt>Density</dt><dd>{formatNumber(s.density)}</dd>
            </dl>
            <p class="small muted">Generated in {formatNumber(meta.generationMs)} ms · analysed in {formatNumber(s.computeMs)} ms</p>
          {:else if meta.statsError}
            <p class="error-text">{meta.statsError}</p>
            <button onclick={() => meta && workspace.computeStats(meta.id)}>Retry</button>
          {:else}
            <p class="small muted"><span class="spinner"></span> Computing…</p>
          {/if}
        </section>

        {#if paramDefs.length}
          <section>
            <h4>Parameters</h4>
            <dl>
              {#each paramDefs as p (p.key)}
                <dt>{p.label}</dt><dd>{formatParam(meta.params[p.key])}</dd>
              {/each}
            </dl>
          </section>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .graph-view {
    position: absolute;
    inset: 0;
    background: #050d1c;
  }

  .overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .hud {
    position: absolute;
    z-index: 5;
  }

  .top-left {
    top: 0.75rem;
    left: 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    pointer-events: none;
    max-width: calc(100% - 22rem);
    text-shadow: 0 1px 3px #000;
  }

  .title {
    font-size: 1.05rem;
  }

  .hint {
    opacity: 0.7;
  }

  .top-right {
    top: 0.75rem;
    right: 0.9rem;
    display: flex;
    gap: 0.3rem;
  }

  .controls button {
    width: 2rem;
    height: 2rem;
    background: rgba(13, 30, 58, 0.85);
  }

  .info {
    top: 3.4rem;
    right: 0.9rem;
    width: 17.5rem;
    max-height: calc(100% - 4.4rem);
    overflow-y: auto;
    background: rgba(13, 30, 58, 0.92);
    backdrop-filter: blur(6px);
    padding: 0.2rem 0.85rem 0.6rem;
    font-size: 0.85rem;
  }

  section {
    padding: 0.6rem 0;
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  section:last-child {
    border-bottom: none;
  }

  h4 {
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-muted);
  }

  label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  label input[type='range'] {
    width: 8rem;
  }

  .check {
    justify-content: flex-start;
    cursor: pointer;
  }

  .warn {
    color: var(--warning);
  }

  .legend {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }

  .bar {
    flex: 1;
    height: 6px;
    border-radius: 3px;
    background: linear-gradient(90deg, #4a73f5, #3dcf8f, #f5b545, #ff6161);
  }

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.2rem 0.75rem;
    margin: 0;
  }

  dt {
    color: var(--text-muted);
  }

  dd {
    margin: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  p {
    margin: 0;
  }
</style>
