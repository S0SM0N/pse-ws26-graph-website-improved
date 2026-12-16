<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';

  interface Props extends Omit<HTMLInputAttributes, 'value' | 'oninput' | 'type'> {
    value: number;
    /** Called with the parsed number; empty input yields NaN. */
    onvalue: (v: number) => void;
  }
  let { value, onvalue, ...rest }: Props = $props();

  let el: HTMLInputElement;
  const parse = (s: string) => (s.trim() === '' ? NaN : Number(s));
  const same = (a: number, b: number) => a === b || (Number.isNaN(a) && Number.isNaN(b));

  // Only write to the DOM when the value really differs, so intermediate input such as "0." or "1e" is not clobbered.
  $effect(() => {
    const v = value;
    if (el && !same(parse(el.value), v)) el.value = Number.isFinite(v) ? String(v) : '';
  });
</script>

<input bind:this={el} type="number" inputmode="decimal" oninput={(e) => onvalue(parse(e.currentTarget.value))} {...rest} />
