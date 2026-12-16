<script lang="ts">
  import { workspace } from '../lib/store/workspace.svelte';
</script>

<div class="toasts" role="status" aria-live="polite">
  {#each workspace.toasts as t (t.id)}
    <div class="toast {t.kind}">
      <span>{t.text}</span>
      <button class="ghost icon" aria-label="Dismiss" onclick={() => workspace.dismiss(t.id)}>×</button>
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    right: 1rem;
    bottom: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    z-index: 100;
    max-width: min(28rem, calc(100vw - 2rem));
  }

  .toast {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    justify-content: space-between;
    padding: 0.65rem 0.8rem;
    background: var(--bg-elev-2);
    border: 1px solid var(--border-strong);
    border-left: 4px solid var(--accent);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    font-size: 0.9rem;
  }

  .toast.error {
    border-left-color: var(--danger);
  }

  .toast.success {
    border-left-color: var(--success);
  }
</style>
