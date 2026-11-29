<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../lib/i18n/index.ts';
  import { currentMonth, formatMonth, nextMonth, previousMonth } from '../lib/date.ts';
  import { monthBounds, type MonthBounds } from '../lib/month-bounds.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    month: string;
    onchange: (month: string) => void;
    /**
     * When given, the arrows stop one month beyond the months that have movements (the current
     * month always counts), so nobody pages through empty years. Without it there is no limit.
     */
    storage?: Storage;
    /** Something small after the next arrow, such as the button that shows hidden amounts. */
    children?: Snippet;
  }
  let { month, onchange, storage, children }: Props = $props();
  let bounds = $state.raw<MonthBounds | null>(null);
  // Read again whenever the month changes: saving a movement in a new month moves the limits.
  $effect(() => {
    void month;
    if (!storage) return;
    let stale = false;
    storage.movementMonthRange().then(
      (range) => {
        if (!stale) bounds = monthBounds(range, currentMonth());
      },
      () => {},
    );
    return () => {
      stale = true;
    };
  });
  const atStart = $derived(bounds !== null && previousMonth(month) < bounds.min);
  const atEnd = $derived(bounds !== null && nextMonth(month) > bounds.max);
</script>

<div class="picker">
  <button
    class="btn btn-icon"
    type="button"
    onclick={() => onchange(previousMonth(month))}
    disabled={atStart}
    aria-label={t('month.previous')}
  >
    <Icon name="chevron-left" size={24} />
  </button>
  <h2 aria-live="polite">{formatMonth(month)}</h2>
  <div class="end">
    <button
      class="btn btn-icon"
      type="button"
      onclick={() => onchange(nextMonth(month))}
      disabled={atEnd}
      aria-label={t('month.next')}
    >
      <Icon name="chevron-right" size={24} />
    </button>
    {@render children?.()}
  </div>
</div>

<style>
  .picker {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
  }
  .end {
    display: flex;
    align-items: center;
    gap: var(--space-1, 4px);
  }
</style>
