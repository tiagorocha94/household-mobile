<script lang="ts">
  import { settle, type Loaded } from '../lib/loading.ts';
  import { t } from '../lib/i18n/index.ts';
  import type { Snippet } from 'svelte';
  import type { Category } from '../lib/categories.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { Movement } from '../lib/types.ts';
  import { compareMonths, type MonthComparison } from '../lib/compare.ts';
  import { previousMonth } from '../lib/date.ts';
  import { buildMonthView, type MonthView } from '../lib/view.ts';

  interface Props {
    storage: Storage;
    month: string;
    categories: readonly Category[];
    /** Shown once the month has loaded, with how it compares with the month before (null if unknown). */
    children: Snippet<[MonthView, MonthComparison | null]>;
    /** Told what the screen shows: the view once loaded, null while loading or on an error. */
    onview?: (view: MonthView | null) => void;
  }
  let { storage, month, categories, children, onview = () => {} }: Props = $props();

  let loaded = $state<Loaded<Movement[]>>({ kind: 'loading' });
  // The month before, only for the comparison: if it cannot be read, the month is shown without one.
  let before = $state<Movement[] | null>(null);

  $effect(() => {
    const selected = month;
    let stale = false;
    loaded = { kind: 'loading' };
    settle(
      storage.listMovements(selected),
      (state) => (loaded = state),
      () => stale,
    );
    before = null;
    storage.listMovements(previousMonth(selected)).then(
      (movements) => {
        if (!stale) before = movements;
      },
      () => {},
    );
    return () => {
      stale = true;
    };
  });

  const view = $derived(
    loaded.kind === 'ready' ? buildMonthView(loaded.value, month, categories) : null,
  );
  const comparison = $derived(
    loaded.kind === 'ready' && before !== null
      ? compareMonths(loaded.value, before, month, categories)
      : null,
  );
  $effect(() => onview(view));
</script>

{#if loaded.kind === 'loading'}
  <p class="muted">{t('common.loading')}</p>
{:else if loaded.kind === 'error'}
  <p class="error" role="alert">{t('common.loadMonthError', { message: loaded.message })}</p>
{:else if view}
  {@render children(view, comparison)}
{/if}
