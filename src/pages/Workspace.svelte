<script lang="ts">
  import DatasetSidebar from '../components/DatasetSidebar.svelte';
  import GeneratorPanel from '../components/GeneratorPanel.svelte';
  import GraphView from '../components/GraphView.svelte';
  import TableView from '../components/TableView.svelte';
  import PlotView from '../components/PlotView.svelte';
  import { router } from '../lib/router.svelte';
  import { workspace } from '../lib/store/workspace.svelte';
  import { exportGraphsAsZip } from '../lib/io/exportGraphs';
  import { MODEL_IDS } from '../lib/models';
  import type { GraphModel } from '../lib/types';

  type View = 'graph' | 'table' | 'plot';
  let view = $state<View>('graph');
  let exportOpen = $state(false);

  const urlModel = $derived(router.segments[1]?.toUpperCase());
  const model = $derived<GraphModel>(
    urlModel === 'IMPORT' || MODEL_IDS.includes(urlModel as never) ? (urlModel as GraphModel) : 'GIRG',
  );

  const ds = $derived(workspace.activeDataset);
  const selectedGraphs = $derived(ds?.graphs.filter((g) => workspace.selected.has(g.id)) ?? []);

  async function exportZip(which: 'selected' | 'all' | 'active') {
    exportOpen = false;
    if (!ds) return;
    const graphs = which === 'all' ? ds.graphs : which === 'selected' ? selectedGraphs : workspace.activeGraph ? [workspace.activeGraph] : [];
    const name = which === 'active' && graphs[0] ? graphs[0].label : ds.name;
    try {
      await exportGraphsAsZip(graphs, name);
    } catch (e) {
      workspace.notify('error', `Export failed: ${(e as Error).message}`);
    }
  }

  function onWindowClick(e: MouseEvent) {
    if (exportOpen && !(e.target as HTMLElement).closest('.export')) exportOpen = false;
  }
</script>

<svelte:window onclick={onWindowClick} />

<div class="workspace">
  <DatasetSidebar />
  <GeneratorPanel {model} onmodelchange={(m) => router.go(`/workspace/${m}`)} />

  <section class="main">
    <div class="toolbar">
      <div class="tabs" role="tablist">
        {#each [['graph', 'Graph'], ['table', 'Table'], ['plot', 'Plot']] as [id, label] (id)}
          <button role="tab" aria-selected={view === id} class:active={view === id} onclick={() => (view = id as View)}>{label}</button>
        {/each}
      </div>

      <div class="spacer"></div>

      {#if workspace.job}
        <div class="job">
          <span class="spinner"></span>
          <span>{workspace.job}</span>
          {#if workspace.jobProgress !== null}
            <progress max="1" value={workspace.jobProgress}></progress>
          {/if}
          <button class="danger" onclick={() => workspace.cancel()}>Cancel</button>
        </div>
      {/if}

      <div class="export">
        <button onclick={() => (exportOpen = !exportOpen)} aria-haspopup="menu" aria-expanded={exportOpen} disabled={!ds || ds.graphs.length === 0}>
          Export ▾
        </button>
        {#if exportOpen}
          <div class="menu" role="menu" style="right: 0; top: calc(100% + 4px)">
            <button role="menuitem" disabled={!workspace.activeGraph} onclick={() => exportZip('active')}>Current graph (.zip)</button>
            <button role="menuitem" disabled={selectedGraphs.length === 0} onclick={() => exportZip('selected')}>
              Selected graphs ({selectedGraphs.length}) (.zip)
            </button>
            <button role="menuitem" onclick={() => exportZip('all')}>Whole data set ({ds?.graphs.length ?? 0}) (.zip)</button>
          </div>
        {/if}
      </div>
    </div>

    <div class="view">
      {#if view === 'graph'}
        <GraphView />
      {:else if view === 'table'}
        <TableView onopen={() => (view = 'graph')} />
      {:else}
        <PlotView />
      {/if}
    </div>
  </section>
</div>

<style>
  .workspace {
    display: grid;
    grid-template-columns: 250px 310px minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }

  .main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.9rem;
    border-bottom: 1px solid var(--border);
    background: var(--bg-elev);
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
    padding: 0.35rem 1rem;
    font-weight: 600;
    color: var(--text-muted);
  }

  .tabs button.active {
    background: var(--bg-elev-2);
    color: var(--text);
  }

  .spacer {
    flex: 1;
  }

  .job {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 0.88rem;
    color: var(--text-muted);
  }

  .job progress {
    width: 7rem;
    accent-color: var(--accent);
  }

  .export {
    position: relative;
  }

  .view {
    flex: 1;
    min-height: 0;
    overflow: auto;
    position: relative;
  }

  @media (max-width: 1100px) {
    .workspace {
      grid-template-columns: 210px 280px minmax(0, 1fr);
    }
  }

  @media (max-width: 850px) {
    .workspace {
      grid-template-columns: 1fr;
      height: auto;
    }
    .view {
      min-height: 70vh;
    }
  }
</style>
