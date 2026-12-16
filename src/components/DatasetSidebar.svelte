<script lang="ts">
  import { workspace } from '../lib/store/workspace.svelte';
  import { graphTitle } from '../lib/io/exportGraphs';

  let creating = $state(false);
  let newName = $state('');
  let renamingId = $state<string | null>(null);
  let renameValue = $state('');

  const ds = $derived(workspace.activeDataset);
  const graphs = $derived(ds?.graphs ?? []);
  const allSelected = $derived(graphs.length > 0 && graphs.every((g) => workspace.selected.has(g.id)));

  function focus(node: HTMLInputElement) {
    node.focus();
    node.select();
  }

  function create() {
    if (!newName.trim()) return;
    workspace.createDataset(newName);
    creating = false;
    newName = '';
  }

  function startRename(id: string, current: string) {
    renamingId = id;
    renameValue = current;
  }

  function commitRename(kind: 'dataset' | 'graph') {
    if (renamingId) {
      if (kind === 'dataset') workspace.renameDataset(renamingId, renameValue);
      else workspace.renameGraph(renamingId, renameValue);
    }
    renamingId = null;
  }

  function renameKeys(e: KeyboardEvent, kind: 'dataset' | 'graph') {
    if (e.key === 'Enter') commitRename(kind);
    if (e.key === 'Escape') renamingId = null;
  }

  function deleteDataset(id: string, name: string) {
    if (confirm(`Delete data set "${name}" and all of its graphs?`)) void workspace.deleteDataset(id);
  }

  function toggleAll() {
    if (allSelected) graphs.forEach((g) => workspace.selected.delete(g.id));
    else graphs.forEach((g) => workspace.selected.add(g.id));
  }

  function deleteSelected() {
    const ids = graphs.filter((g) => workspace.selected.has(g.id)).map((g) => g.id);
    if (ids.length && confirm(`Delete ${ids.length} graph(s)?`)) void workspace.deleteGraphs(ids);
  }
</script>

<aside class="sidebar">
  <div class="section">
    <div class="heading">
      <h4>Data sets</h4>
      <button class="ghost icon" title="New data set" aria-label="New data set" onclick={() => (creating = !creating)}>＋</button>
    </div>

    {#if creating}
      <form class="new" onsubmit={(e) => { e.preventDefault(); create(); }}>
        <input placeholder="Name" bind:value={newName} use:focus onkeydown={(e) => e.key === 'Escape' && (creating = false)} />
        <button class="primary" type="submit" disabled={!newName.trim()}>Add</button>
      </form>
    {/if}

    <ul class="list">
      {#each workspace.datasets as d (d.id)}
        <li class:active={d.id === workspace.activeDatasetId}>
          {#if renamingId === d.id}
            <input class="rename" bind:value={renameValue} use:focus onblur={() => commitRename('dataset')} onkeydown={(e) => renameKeys(e, 'dataset')} />
          {:else}
            <button class="item" onclick={() => workspace.selectDataset(d.id)} ondblclick={() => startRename(d.id, d.name)} title="Double-click to rename">
              <span class="label">{d.name}</span>
              <span class="count">{d.graphs.length}</span>
            </button>
            <div class="actions">
              <button class="ghost icon" title="Rename" aria-label="Rename data set" onclick={() => startRename(d.id, d.name)}>✎</button>
              <button class="ghost icon danger" title="Delete" aria-label="Delete data set" onclick={() => deleteDataset(d.id, d.name)}>🗑</button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </div>

  <div class="section grow">
    <div class="heading">
      <h4>Graphs</h4>
      {#if graphs.length}
        <label class="small muted select-all"><input type="checkbox" checked={allSelected} onchange={toggleAll} /> all</label>
      {/if}
    </div>

    {#if !workspace.loaded}
      <p class="muted small"><span class="spinner"></span> Loading…</p>
    {:else if graphs.length === 0}
      <p class="muted small">No graphs yet. Choose a model and press <b>Generate</b>.</p>
    {:else}
      <ul class="list graphs">
        {#each graphs as g (g.id)}
          <li class:active={g.id === workspace.activeGraphId}>
            <input
              type="checkbox"
              aria-label={`Select ${g.label}`}
              checked={workspace.selected.has(g.id)}
              onchange={(e) => (e.currentTarget.checked ? workspace.selected.add(g.id) : workspace.selected.delete(g.id))}
            />
            {#if renamingId === g.id}
              <input class="rename" bind:value={renameValue} use:focus onblur={() => commitRename('graph')} onkeydown={(e) => renameKeys(e, 'graph')} />
            {:else}
              <button class="item" title={graphTitle(g)} onclick={() => (workspace.activeGraphId = g.id)} ondblclick={() => startRename(g.id, g.label)}>
                <span class="label">{g.label}</span>
                <span class="meta">
                  {g.n.toLocaleString()} / {g.m.toLocaleString()}
                  {#if !g.stats && !g.statsError}<span class="spinner tiny" title="Computing properties…"></span>{/if}
                  {#if g.statsError}<span class="error-text" title={g.statsError}>!</span>{/if}
                </span>
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      <div class="footer">
        <span class="small muted">{workspace.selected.size} selected</span>
        <button class="danger small" disabled={workspace.selected.size === 0} onclick={deleteSelected}>Delete selected</button>
      </div>
    {/if}
  </div>
</aside>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    background: #071226;
    border-right: 1px solid var(--border);
    min-height: 0;
    overflow: hidden;
  }

  .section {
    padding: 0.8rem 0.7rem;
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-height: 0;
  }

  .section:first-child {
    max-height: 40%;
  }

  .grow {
    flex: 1;
    border-bottom: none;
  }

  .heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h4 {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-muted);
  }

  .new {
    display: flex;
    gap: 0.35rem;
  }

  .new input {
    flex: 1;
  }

  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    border-radius: var(--radius-sm);
    padding-left: 0.3rem;
  }

  li:hover {
    background: var(--bg-elev);
  }

  li.active {
    background: var(--accent-soft);
    box-shadow: inset 3px 0 0 var(--accent);
  }

  .item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
    background: transparent;
    border: none;
    padding: 0.35rem 0.25rem;
    text-align: left;
  }

  .item:hover:not(:disabled) {
    background: transparent;
  }

  .label {
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.9rem;
  }

  .count,
  .meta {
    font-size: 0.75rem;
    color: var(--text-muted);
    display: flex;
    gap: 0.35rem;
    align-items: center;
  }

  .actions {
    display: none;
    padding-right: 0.2rem;
  }

  li:hover .actions,
  li.active .actions {
    display: flex;
  }

  .rename {
    flex: 1;
    margin: 0.2rem 0.3rem 0.2rem 0;
  }

  .select-all {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    cursor: pointer;
  }

  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 0.4rem;
    border-top: 1px solid var(--border);
  }

  .footer button {
    padding: 0.25rem 0.6rem;
  }

  .spinner.tiny {
    width: 0.65rem;
    height: 0.65rem;
    border-width: 1.5px;
  }
</style>
