<script lang="ts">
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { formatCents } from '../lib/money.ts';
  import {
    rowTotals,
    toggleCategory,
    toolsShown,
    visibleRows,
    type MovementSort,
  } from '../lib/movement-filter.ts';
  import { allRows } from '../lib/view.ts';
  import { iconColorOn } from '../lib/color.ts';
  import type { Snippet } from 'svelte';
  import type { Category } from '../lib/categories.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { Direction, Pending } from '../lib/types.ts';
  import AddButtons from './AddButtons.svelte';
  import { menuIcon } from '../lib/navigation.ts';
  import EmptyState from './EmptyState.svelte';
  import FilterSheet from './FilterSheet.svelte';
  import Icon from './Icon.svelte';
  import ScreenHeader from './ScreenHeader.svelte';
  import MonthData from './MonthData.svelte';
  import MonthPicker from './MonthPicker.svelte';
  import PendingList from './PendingList.svelte';
  import MovementList from './MovementList.svelte';
  import SortSheet from './SortSheet.svelte';

  interface Props {
    /** Shows less: the filter, sort and recurring buttons wait until one of them is on. */
    simplified?: boolean;
    /** The phone is connected to the server, so it can say where money went. */
    connected?: boolean;
    storage: Storage;
    month: string;
    categories: readonly Category[];
    /** The categories whose movements are listed; none lists them all. */
    selected: readonly string[];
    onselect: (selected: string[]) => void;
    /** The tags chosen; a movement is listed when it has any of them (and a chosen category). */
    tags: readonly string[];
    ontags: (tags: string[]) => void;
    /** Whether only the movements created by recurring movements are listed. */
    recurringOnly: boolean;
    onrecurringonly: (on: boolean) => void;
    sort: MovementSort;
    onsort: (sort: MovementSort) => void;
    onmonth: (month: string) => void;
    onadd: (direction: Direction) => void;
    onedit: (id: number) => void;
    /** Movements waiting to be confirmed (all months), shown above the list. */
    pending: readonly Pending[];
    onconfirm: (id: number) => void;
    onback: () => void;
    menu: Snippet;
  }
  let {
    storage,
    connected = false,
    simplified = false,
    month,
    categories,
    selected,
    onselect,
    tags,
    ontags,
    recurringOnly,
    onrecurringonly,
    sort,
    onsort,
    onmonth,
    onadd,
    onedit,
    pending,
    onconfirm,
    onback,
    menu,
  }: Props = $props();

  let filtering = $state(false);
  // Every tag used, for the filter sheet; read again each time the sheet opens.
  let usedTags = $state<string[]>([]);
  $effect(() => {
    if (!filtering) return;
    let stale = false;
    storage.listTags().then(
      (found) => {
        if (!stale) usedTags = found;
      },
      () => {
        if (!stale) usedTags = [];
      },
    );
    return () => {
      stale = true;
    };
  });
  const filterCount = $derived(selected.length + tags.length);
  let sorting = $state(false);
</script>

<main class="screen movements">
  <ScreenHeader title={t('menu.movements')} {onback} {menu} />

  {#if pending.length > 0}
    <PendingList {pending} {categories} onopen={onconfirm} />
  {/if}

  <MonthPicker {month} {storage} onchange={onmonth} />
  <div>
    <MonthData {storage} {month} {categories}>
      {#snippet children(view)}
        {@const everything = allRows(view)}
        {@const rows = visibleRows(everything, { selected, tags, recurringOnly, sort })}
        {@const totals = rowTotals(rows)}
        {@const looks = new Map(
          [...view.expense.totals, ...view.income.totals].map((r) => [r.category, r]),
        )}
        {#if toolsShown({ simplified, selected, tags, recurringOnly, sort })}
          <div class="tools">
            <button
              class="btn pill"
              class:active={filterCount > 0}
              type="button"
              onclick={() => (filtering = true)}
            >
              <Icon name="list-filter" size={18} />
              {filterCount > 0
                ? t('movements.filterCount', { count: filterCount })
                : t('movements.filter')}
            </button>
            <button
              class="btn pill"
              class:active={sort !== 'date-desc'}
              type="button"
              onclick={() => (sorting = true)}
              aria-label={t('movements.sort')}
            >
              <Icon name="arrow-up-down" size={18} />
              {t(`sort.short.${sort}`)}
            </button>
            <button
              class="btn pill"
              class:active={recurringOnly}
              type="button"
              aria-pressed={recurringOnly}
              onclick={() => onrecurringonly(!recurringOnly)}
            >
              <Icon name="repeat" size={18} />
              {t('movements.recurringOnly')}
            </button>
          </div>
        {/if}
        {#if filterCount > 0}
          <ul class="chips" aria-label={t('filter.title')}>
            {#each selected as name (name)}
              {@const look = looks.get(name)}
              <li class="chip">
                {#if look}
                  <span class="badge" style:background={look.color}>
                    <Icon name={look.icon} size={14} color={iconColorOn(look.color)} />
                  </span>
                {/if}
                <span>{categoryLabel(name)}</span>
                <button
                  type="button"
                  class="clear"
                  onclick={() => onselect(toggleCategory(selected, name))}
                  aria-label={t('movements.removeFilter', { name: categoryLabel(name) })}
                >
                  <Icon name="x" size={16} />
                </button>
              </li>
            {/each}
            {#each tags as tag (tag)}
              <li class="chip" data-testid="tag-filter-chip">
                <span>{tag}</span>
                <button
                  type="button"
                  class="clear"
                  onclick={() => ontags(tags.filter((x) => x !== tag))}
                  aria-label={t('movements.removeFilter', { name: tag })}
                >
                  <Icon name="x" size={16} />
                </button>
              </li>
            {/each}
            <li>
              <button
                type="button"
                class="link"
                onclick={() => {
                  onselect([]);
                  ontags([]);
                }}
              >
                {t('movements.clearAll')}
              </button>
            </li>
          </ul>
        {/if}
        {#if filtering}
          <FilterSheet
            {categories}
            {selected}
            matching={rows.length}
            onchange={onselect}
            {tags}
            {usedTags}
            {ontags}
            onclose={() => (filtering = false)}
          />
        {/if}
        {#if sorting}
          <SortSheet {sort} onchange={onsort} onclose={() => (sorting = false)} />
        {/if}
        <p class="totals" data-testid="movement-totals">
          <span class="muted">
            {t(totals.count === 1 ? 'movements.countOne' : 'movements.count', {
              count: totals.count,
            })}
          </span>
          <span>
            <strong class="in">+{formatCents(totals.incomeCents)}</strong>
            ·
            <strong class="out">−{formatCents(totals.expenseCents)}</strong>
          </span>
        </p>
        {#if rows.length === 0}
          {#if filterCount > 0 || recurringOnly}
            <EmptyState icon={menuIcon('movements')} title={t('movements.noneMatching')} />
          {:else}
            <EmptyState
              icon={menuIcon('movements')}
              title={t('movements.none')}
              text={t('movements.noneText')}
            />
          {/if}
        {:else}
          <MovementList {rows} {onedit} {connected} />
        {/if}
      {/snippet}
    </MonthData>
  </div>

  <AddButtons {onadd} />
</main>

<style>
  .movements {
    padding-bottom: calc(5.5rem + env(safe-area-inset-bottom));
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: var(--space-2) 0;
  }
  .pill {
    flex: 1;
    border-radius: 999px;
    background: var(--bg);
    font-weight: 600;
    white-space: nowrap;
  }
  .pill.active {
    border: 2px solid var(--accent);
    color: var(--accent);
  }
  .chips {
    list-style: none;
    margin: 0 0 var(--space-2);
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: 0 0 0 var(--space-2);
    border: 1px solid var(--rule);
    border-radius: 999px;
    font-weight: 600;
  }
  .link {
    min-height: 2.75rem;
    padding: 0 var(--space-2);
    border: 0;
    background: transparent;
    color: var(--accent);
    font-weight: 600;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
  }
  .clear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 2.75rem;
    min-height: 2.75rem;
    border: 0;
    background: transparent;
    color: var(--ink);
  }
  .totals {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin: 0;
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--rule);
  }
</style>
