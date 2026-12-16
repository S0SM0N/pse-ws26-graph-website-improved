<script lang="ts">
  import NumberInput from './NumberInput.svelte';
  import { formatParam, type ParamDef } from '../lib/models';
  import { paramValues, rangeable, SCALES, type ParamSpec, type Scale } from '../lib/spec';

  interface Props {
    def: ParamDef;
    spec: ParamSpec;
    /** Seeds only: drawn randomly for every graph. */
    random?: boolean;
    error?: string;
    onchange: (spec: ParamSpec) => void;
    onrandom?: (random: boolean) => void;
  }
  let { def, spec, random = false, error, onchange, onrandom }: Props = $props();

  const id = $derived(`p-${def.key}`);
  const canRange = $derived(rangeable(def));

  /** Switch between a single value and a range, carrying the current value over. */
  function setMode(mode: 'fixed' | 'range') {
    if (mode === spec.mode) return;
    if (mode === 'range') {
      const v = spec.mode === 'fixed' && typeof spec.value === 'number' && Number.isFinite(spec.value) ? spec.value : Number(def.default);
      const to = Number.isFinite(v) ? (def.max !== undefined ? Math.min(def.max, v * 10) : v * 10) : 10;
      onchange({ mode: 'range', from: Number.isFinite(v) ? v : 2, to, steps: 5, scale: def.kind === 'int' ? 'log' : 'lin' });
    } else {
      onchange({ mode: 'fixed', value: spec.mode === 'range' ? spec.from : def.default });
    }
  }

  function patchRange(patch: Partial<{ from: number; to: number; steps: number; scale: Scale }>) {
    if (spec.mode === 'range') onchange({ ...spec, ...patch });
  }

  const preview = $derived.by(() => {
    if (spec.mode !== 'range' || error) return '';
    const vals = paramValues(def, spec);
    const shown = vals.length > 6 ? [...vals.slice(0, 3), '…', ...vals.slice(-2)] : vals;
    return `${shown.map((v) => (v === '…' ? v : formatParam(v as number))).join(' · ')}  (${vals.length} value${vals.length === 1 ? '' : 's'})`;
  });
</script>

<div class="field" class:range={spec.mode === 'range'} title={def.help}>
  <div class="head">
    <label for={id}>{def.label} <span class="sym">{def.symbol}</span></label>

    {#if def.kind === 'seed'}
      <label class="inline"><input type="checkbox" checked={random} onchange={(e) => onrandom?.(e.currentTarget.checked)} /> random</label>
    {:else if def.kind === 'bool'}
      <div class="seg" role="radiogroup" aria-label={def.label}>
        {#each [['off', false], ['on', true]] as [text, v] (text)}
          <button type="button" role="radio" aria-checked={spec.mode === 'fixed' && spec.value === v} class:on={spec.mode === 'fixed' && spec.value === v} onclick={() => onchange({ mode: 'fixed', value: v as boolean })}>{text}</button>
        {/each}
        <button type="button" role="radio" aria-checked={spec.mode === 'both'} class:on={spec.mode === 'both'} onclick={() => onchange({ mode: 'both' })} title="Generate graphs for both values">both</button>
      </div>
    {:else if canRange}
      <div class="seg" role="radiogroup" aria-label={`${def.label} mode`}>
        <button type="button" role="radio" aria-checked={spec.mode === 'fixed'} class:on={spec.mode === 'fixed'} onclick={() => setMode('fixed')}>value</button>
        <button type="button" role="radio" aria-checked={spec.mode === 'range'} class:on={spec.mode === 'range'} onclick={() => setMode('range')}>range</button>
      </div>
    {/if}
  </div>

  {#if def.kind === 'bool'}
    <!-- the segmented control is the input -->
  {:else if spec.mode === 'fixed'}
    <div class="row">
      {#if def.allowInfinity && spec.value === Infinity}
        <input {id} value="∞ (threshold model)" disabled />
      {:else}
        <NumberInput
          {id}
          value={random ? NaN : (spec.value as number)}
          onvalue={(v) => onchange({ mode: 'fixed', value: v })}
          step={def.kind === 'float' ? (def.step ?? 'any') : 1}
          min={def.min}
          max={def.max}
          disabled={random}
          placeholder={random ? 'random for every graph' : ''}
          aria-invalid={!!error}
        />
      {/if}
      {#if def.allowInfinity}
        <label class="inline"><input type="checkbox" checked={spec.value === Infinity} onchange={(e) => onchange({ mode: 'fixed', value: e.currentTarget.checked ? Infinity : 2 })} /> ∞</label>
      {/if}
    </div>
  {:else if spec.mode === 'range'}
    <div class="range-grid">
      <label class="sub">from <NumberInput {id} value={spec.from} onvalue={(v) => patchRange({ from: v })} step="any" aria-invalid={!!error} /></label>
      <label class="sub">to <NumberInput value={spec.to} onvalue={(v) => patchRange({ to: v })} step="any" aria-invalid={!!error} /></label>
      <label class="sub">steps <NumberInput value={spec.steps} onvalue={(v) => patchRange({ steps: v })} min={1} step={1} aria-invalid={!!error} /></label>
      <div class="sub">
        scale
        <div class="seg scale" role="radiogroup" aria-label="Scale">
          {#each SCALES as s (s.id)}
            <button type="button" role="radio" title={s.help} aria-checked={spec.scale === s.id} class:on={spec.scale === s.id} onclick={() => patchRange({ scale: s.id })}>{s.label}</button>
          {/each}
        </div>
      </div>
    </div>
    {#if preview}<span class="preview">{preview}</span>{/if}
  {/if}

  {#if error}<span class="error-text">{error}</span>{/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .field.range {
    background: var(--bg-input);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    padding: 0.45rem 0.5rem 0.5rem;
    margin: 0 -0.5rem;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .head > label:first-child {
    flex: 1;
    font-size: 0.85rem;
    font-weight: 600;
  }

  .sym {
    font-family: var(--mono);
    font-weight: 400;
    font-size: 0.78rem;
    color: var(--text-muted);
  }

  .inline {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.8rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  .row :global(input:not([type='checkbox'])) {
    flex: 1;
  }

  .seg {
    display: inline-flex;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    overflow: hidden;
  }

  .seg button {
    border: none;
    border-radius: 0;
    background: transparent;
    padding: 0.12rem 0.5rem;
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .seg button + button {
    border-left: 1px solid var(--border-strong);
  }

  .seg button.on {
    background: var(--accent-strong);
    color: #fff;
  }

  .range-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 0.35rem 0.45rem;
  }

  .sub {
    display: flex;
    flex-direction: column;
    gap: 0.12rem;
    font-size: 0.74rem;
    color: var(--text-muted);
  }

  .sub :global(input) {
    width: 100%;
  }

  .scale {
    align-self: stretch;
  }

  .scale button {
    flex: 1;
    padding: 0.3rem 0;
  }

  .preview {
    font-family: var(--mono);
    font-size: 0.72rem;
    color: var(--text-muted);
    overflow-wrap: anywhere;
  }
</style>
