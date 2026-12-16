<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Name shown on the collapsed rail and in tooltips. */
    title: string;
    /** Extra info on the rail, e.g. "3 graphs". */
    badge?: string;
    width: number;
    collapsed: boolean;
    minWidth?: number;
    maxWidth?: number;
    onresize: (width: number) => void;
    ontoggle: (collapsed: boolean) => void;
    children: Snippet;
  }
  let { title, badge, width, collapsed, minWidth = 190, maxWidth = 560, onresize, ontoggle, children }: Props = $props();

  /** Dragging narrower than this collapses the column. */
  const COLLAPSE_BELOW = 130;
  const clamp = (w: number) => Math.min(maxWidth, Math.max(minWidth, w));

  let dragging = $state(false);
  let startX = 0;
  let startW = 0;

  function onpointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragging = true;
    startX = e.clientX;
    startW = width;
    e.preventDefault();
  }

  function onpointermove(e: PointerEvent) {
    if (!dragging) return;
    const w = startW + (e.clientX - startX);
    if (w < COLLAPSE_BELOW) {
      dragging = false;
      ontoggle(true);
      return;
    }
    onresize(clamp(w));
  }

  function onpointerup() {
    dragging = false;
  }

  function onkeydown(e: KeyboardEvent) {
    const step = e.shiftKey ? 50 : 15;
    if (e.key === 'ArrowLeft') onresize(clamp(width - step));
    else if (e.key === 'ArrowRight') onresize(clamp(width + step));
    else if (e.key === 'Enter' || e.key === ' ') ontoggle(true);
    else return;
    e.preventDefault();
  }
</script>

{#if collapsed}
  <button class="rail" title={`Expand ${title}`} aria-label={`Expand ${title}`} aria-expanded="false" onclick={() => ontoggle(false)}>
    <span class="chevron">»</span>
    <span class="rail-title">{title}</span>
    {#if badge}<span class="rail-badge">{badge}</span>{/if}
  </button>
{:else}
  <div class="column" class:dragging style:width={`${width}px`}>
    {@render children()}
    <button class="collapse" title={`Collapse ${title}`} aria-label={`Collapse ${title}`} aria-expanded="true" onclick={() => ontoggle(true)}>«</button>
    <!-- A focusable separator with a value is the ARIA "window splitter" widget, i.e. interactive. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="handle"
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${title} (arrow keys, Enter collapses)`}
      aria-valuenow={width}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      tabindex="0"
      title="Drag to resize · double-click to collapse"
      {onpointerdown}
      {onpointermove}
      {onpointerup}
      onpointercancel={onpointerup}
      ondblclick={() => ontoggle(true)}
      {onkeydown}
    ></div>
  </div>
{/if}

<style>
  .column {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    flex-shrink: 0;
  }

  .column > :global(aside) {
    flex: 1;
    min-height: 0;
  }

  .column.dragging {
    user-select: none;
  }

  .handle {
    position: absolute;
    top: 0;
    right: -3px;
    width: 7px;
    height: 100%;
    cursor: col-resize;
    z-index: 20;
    touch-action: none;
  }

  .handle::after {
    content: '';
    position: absolute;
    left: 3px;
    top: 0;
    bottom: 0;
    width: 1px;
    background: transparent;
    transition: background 0.12s;
  }

  .handle:hover::after,
  .handle:focus-visible::after,
  .dragging .handle::after {
    background: var(--accent);
    width: 2px;
    left: 2px;
  }

  .handle:focus-visible {
    outline: none;
  }

  .collapse {
    position: absolute;
    right: -11px;
    bottom: 14px;
    z-index: 21;
    width: 22px;
    height: 22px;
    padding: 0;
    border-radius: 50%;
    font-size: 0.8rem;
    line-height: 1;
    background: var(--bg-elev-2);
    border-color: var(--border-strong);
    color: var(--text-muted);
    opacity: 0.75;
  }

  .column:hover .collapse,
  .collapse:focus-visible {
    opacity: 1;
  }

  .rail {
    width: 34px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    padding: 0.7rem 0;
    border: none;
    border-right: 1px solid var(--border);
    border-radius: 0;
    background: #071226;
    color: var(--text-muted);
    min-height: 0;
    overflow: hidden;
  }

  .rail:hover:not(:disabled) {
    background: var(--bg-elev);
    color: var(--text);
    border-color: var(--border);
  }

  .chevron {
    font-size: 0.9rem;
  }

  .rail-title,
  .rail-badge {
    writing-mode: vertical-rl;
    white-space: nowrap;
  }

  .rail-title {
    font-weight: 700;
    font-size: 0.78rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .rail-badge {
    font-size: 0.75rem;
  }
</style>
