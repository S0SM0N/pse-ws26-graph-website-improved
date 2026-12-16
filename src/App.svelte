<script lang="ts">
  import { onMount } from 'svelte';
  import Home from './pages/Home.svelte';
  import Workspace from './pages/Workspace.svelte';
  import Toasts from './components/Toasts.svelte';
  import { router } from './lib/router.svelte';
  import { workspace } from './lib/store/workspace.svelte';

  onMount(() => {
    void workspace.init();
  });

  const page = $derived(router.segments[0] === 'workspace' ? 'workspace' : 'home');
</script>

<div class="app">
  <header class="app-header">
    <a href="#/" class="brand" aria-label="ICEBERG home">
      <img src={`${import.meta.env.BASE_URL}iceberg.png`} alt="" />
      <span class="name">ICEBERG</span>
      <span class="tagline">Interactive Client-Side Environment for Building and Exploring Random Graphs</span>
    </a>
    <nav>
      <a href="#/" class:active={page === 'home'}>Home</a>
      <a href="#/workspace" class:active={page === 'workspace'}>Workspace</a>
    </nav>
  </header>

  <main>
    {#if page === 'workspace'}
      <Workspace />
    {:else}
      <Home />
    {/if}
  </main>

  <Toasts />
</div>

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .app-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.55rem 1.25rem;
    background: #020c1d;
    border-bottom: 1px solid var(--border);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    text-decoration: none;
    color: var(--text);
    min-width: 0;
  }

  .brand img {
    height: 34px;
  }

  .name {
    font-weight: 800;
    letter-spacing: 0.08em;
    font-size: 1.15rem;
  }

  .tagline {
    color: var(--text-muted);
    font-size: 0.85rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  nav {
    display: flex;
    gap: 0.25rem;
  }

  nav a {
    color: var(--text-muted);
    text-decoration: none;
    padding: 0.4rem 0.8rem;
    border-radius: var(--radius-sm);
    font-weight: 600;
  }

  nav a:hover {
    color: var(--text);
    background: var(--bg-elev-2);
  }

  nav a.active {
    color: var(--text);
    background: var(--accent-soft);
  }

  main {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  @media (max-width: 900px) {
    .tagline {
      display: none;
    }
  }
</style>
