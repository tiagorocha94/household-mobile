<script lang="ts">
  import {
    graphSeries,
    lastTwelveMonths,
    type MonthsSpan,
    neighbourYear,
    selectedMonth,
    shownYear,
    yearByCategory,
    yearChoices,
    type GraphMode,
  } from '../lib/graph-view.ts';
  import { defaultCategory } from '../lib/category-view.ts';
  import { settle, type Loaded } from '../lib/loading.ts';
  import { t } from '../lib/i18n/index.ts';
  import type { Snippet } from 'svelte';
  import { untrack } from 'svelte';
  import type { Category } from '../lib/categories.ts';
  import {
    currentMonth,
    formatMonth,
    formatMonthShort,
    formatMonthShortYear,
    periodLabel,
    yearOf,
  } from '../lib/date.ts';
  import { formatCents } from '../lib/money.ts';
  import { resultKind, resultText, sumSeries, type PeriodTotals } from '../lib/series.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { Movement } from '../lib/types.ts';
  import BarChart from './BarChart.svelte';
  import CategoryGraph from './CategoryGraph.svelte';
  import CategoryChart from './CategoryChart.svelte';
  import CategoryTotals from './CategoryTotals.svelte';
  import TypeTabs from './TypeTabs.svelte';
  import type { Direction } from '../lib/types.ts';
  import Icon from './Icon.svelte';
  import Tabs from './Tabs.svelte';
  import ScreenHeader from './ScreenHeader.svelte';

  interface Props {
    storage: Storage;
    /** The month on the home screen; its year is shown first when it has movements. */
    month: string;
    categories: readonly Category[];
    onback: () => void;
    /** Shows a month on the overview. */
    onopenmonth: (month: string) => void;
    menu: Snippet;
  }
  let { storage, month, categories, onback, onopenmonth, menu }: Props = $props();

  let mode = $state<GraphMode>('year');
  let pickedYear = $state(untrack(() => yearOf(month)));
  let pickedMonth = $state<string | null>(null);
  let direction = $state<Direction>('expense');
  let span = $state<MonthsSpan>('calendar');
  let pickedCategory = $state<string | null>(null);
  const shownCategory = $derived(pickedCategory ?? defaultCategory(categories));
  const rolling = $derived(mode === 'year' && span === 'last12');
  const now = currentMonth();
  const first = lastTwelveMonths(now)[0];

  let loaded = $state<Loaded<Movement[]>>({ kind: 'loading' });

  // Both views need to know which years have movements, so everything is loaded once.
  $effect(() => {
    let stale = false;
    loaded = { kind: 'loading' };
    settle(
      storage.listMovementsBetween('0001-01', '9999-12'),
      (state) => (loaded = state),
      () => stale,
    );
    return () => {
      stale = true;
    };
  });

  const movements = $derived(loaded.kind === 'ready' ? loaded.value : []);
  const choices = $derived(yearChoices(movements, yearOf(month)));
  const year = $derived(shownYear(choices, pickedYear));
  const previous = $derived(neighbourYear(choices, year, -1));
  const next = $derived(neighbourYear(choices, year, 1));

  const series = $derived<PeriodTotals[]>(
    loaded.kind === 'ready' ? graphSeries(mode, movements, categories, year, month, span, now) : [],
  );
  const total = $derived(sumSeries(series));
  const byCategory = $derived(
    mode === 'year' && span === 'calendar' && loaded.kind === 'ready'
      ? yearByCategory(movements, categories, year)
      : null,
  );
  // Only the monthly view has months to open.
  const marked = $derived(
    mode === 'year'
      ? selectedMonth(
          series.map((row) => row.period),
          pickedMonth,
          month,
        )
      : null,
  );

  const options = $derived([
    { value: 'year' as const, label: t('graphs.year') },
    { value: 'years' as const, label: t('graphs.years') },
    { value: 'category' as const, label: t('graphs.category') },
  ]);
</script>

<main class="screen">
  <ScreenHeader title={t('menu.graphs')} {onback} {menu} />

  <Tabs {options} value={mode} onselect={(m) => (mode = m)} label={t('graphs.period')} />

  {#if mode === 'years'}
    <p class="muted help">{t('graphs.helpYears')}</p>
  {:else if mode === 'year' && loaded.kind === 'ready'}
    <div class="chips" role="group" aria-label={t('graphs.span')}>
      {#each [{ value: 'calendar' as const, label: t('graphs.calendarYear') }, { value: 'last12' as const, label: t('graphs.last12') }] as option (option.value)}
        <button
          type="button"
          class="chip"
          aria-pressed={span === option.value}
          onclick={() => (span = option.value)}
        >
          {option.label}
        </button>
      {/each}
    </div>
  {/if}

  {#if mode === 'year' && rolling && loaded.kind === 'ready'}
    <div class="year">
      <span class="spacer"></span>
      <h2 aria-live="polite">
        {formatMonthShort(first)}
        {first.slice(0, 4)} – {formatMonthShort(now)}
        {now.slice(0, 4)}
      </h2>
      <span class="spacer"></span>
    </div>
  {:else if (mode === 'year' || mode === 'category') && loaded.kind === 'ready'}
    <div class="year">
      {#if previous !== null}
        <button
          class="btn btn-icon"
          type="button"
          aria-label={t('graphs.previousYear')}
          onclick={() => (pickedYear = previous)}
        >
          <Icon name="chevron-left" size={24} />
        </button>
      {:else}
        <span class="spacer"></span>
      {/if}
      <h2 aria-live="polite">{year}</h2>
      {#if next !== null}
        <button
          class="btn btn-icon"
          type="button"
          aria-label={t('graphs.nextYear')}
          onclick={() => (pickedYear = next)}
        >
          <Icon name="chevron-right" size={24} />
        </button>
      {:else}
        <span class="spacer"></span>
      {/if}
    </div>
  {/if}

  {#if loaded.kind === 'loading'}
    <p class="muted">{t('common.loading')}</p>
  {:else if loaded.kind === 'error'}
    <p class="error" role="alert">{t('graphs.loadError', { message: loaded.message })}</p>
  {:else if mode === 'category'}
    {#if shownCategory !== null}
      <CategoryGraph
        {movements}
        {categories}
        category={shownCategory}
        onpick={(name) => (pickedCategory = name)}
        {year}
      />
    {/if}
  {:else}
    <BarChart
      {series}
      selected={marked}
      onselect={mode === 'year' ? (period) => (pickedMonth = period) : undefined}
    />

    {#if marked !== null}
      <div class="open-month">
        <strong>{formatMonth(marked)}</strong>
        <button class="btn open-link" type="button" onclick={() => onopenmonth(marked)}>
          {t('graphs.openMonth')}
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    {/if}

    <!-- At a very large font four columns of amounts cannot fit: the table scrolls inside this box. -->
    <div class="scroll" role="region" aria-label={t('graphs.caption')}>
      <table>
        <caption class="sr-only">{t('graphs.caption')}</caption>
        <thead>
          <tr
            ><th scope="col">{t(mode === 'years' ? 'graphs.colYear' : 'graphs.colMonth')}</th><th
              scope="col">{t('graphs.colIncome')}</th
            ><th scope="col">{t('graphs.colExpenses')}</th><th scope="col"
              >{t('graphs.colBalance')}</th
            ></tr
          >
        </thead>
        <tbody>
          {#each series as row (row.period)}
            <tr class:marked={row.period === marked}>
              <th scope="row">
                {#if mode === 'year'}
                  <button
                    class="row-pick"
                    type="button"
                    aria-pressed={row.period === marked}
                    onclick={() => (pickedMonth = row.period)}
                  >
                    {rolling ? formatMonthShortYear(row.period) : periodLabel(row.period)}
                  </button>
                {:else}
                  {periodLabel(row.period)}
                {/if}
              </th>
              <td class="num">{formatCents(row.incomeCents)}</td>
              <td class="num">{formatCents(row.expenseCents)}</td>
              <td
                class="num"
                class:in={resultKind(row.netCents) === 'profit'}
                class:out={resultKind(row.netCents) === 'loss'}
              >
                {resultText(row.netCents)}
              </td>
            </tr>
          {/each}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t('graphs.total')}</th>
            <td class="num">{formatCents(total.incomeCents)}</td>
            <td class="num">{formatCents(total.expenseCents)}</td>
            <td
              class="num"
              class:in={resultKind(total.netCents) === 'profit'}
              class:out={resultKind(total.netCents) === 'loss'}
            >
              {resultText(total.netCents)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>

    {#if byCategory}
      <section class="by-category" aria-labelledby="by-category-title">
        <h2 id="by-category-title">{t('graphs.byCategory', { year })}</h2>
        <TypeTabs tab={direction} ontab={(d) => (direction = d)} />
        {#if byCategory[direction].totals.length === 0}
          <p class="muted">{t('graphs.noCategoryData')}</p>
        {:else}
          <CategoryChart
            slices={byCategory[direction].slices}
            totalCents={byCategory[direction].totalCents}
            {direction}
          />
          <CategoryTotals
            rows={byCategory[direction].totals}
            {direction}
            onselect={(name) => {
              pickedCategory = name;
              mode = 'category';
            }}
          />
        {/if}
      </section>
    {/if}
  {/if}
</main>

<style>
  .help {
    margin: 0;
    font-size: 0.85rem;
  }
  .year {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .spacer {
    width: 2.75rem;
  }
  .year h2 {
    margin: 0;
  }
  .open-month {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0 0 var(--space-2);
    font-size: 0.85rem;
  }
  .chips {
    display: flex;
    gap: var(--space-2);
    margin: var(--space-3) 0 0;
  }
  .chip {
    min-height: 2.25rem;
    padding: 0 var(--space-3);
    border: 1px solid var(--rule);
    border-radius: 999px;
    background: transparent;
    color: var(--ink);
    font-size: 0.9rem;
  }
  .chip[aria-pressed='true'] {
    border: 2px solid var(--accent);
    font-weight: 600;
  }
  .by-category {
    margin-top: var(--space-5);
    padding-top: var(--space-3);
    border-top: 1px solid var(--rule);
  }
  .by-category h2 {
    margin: 0 0 var(--space-1);
    font-size: 0.85rem;
    color: var(--muted);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .open-link {
    border-color: transparent;
    color: var(--accent);
    font-weight: 600;
    padding: 0 var(--space-1);
  }
  .row-pick {
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  tr.marked > * {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  th,
  td {
    padding: 0.3rem 0;
    border-bottom: 1px solid var(--rule);
    text-align: left;
    font-weight: normal;
  }
  thead th {
    color: var(--muted);
  }
  tbody th,
  tfoot th {
    font-weight: 600;
  }
  tfoot td,
  tfoot th {
    font-weight: 600;
  }
  .num {
    text-align: right;
    white-space: nowrap;
    padding-left: var(--space-2);
  }
  thead th:not(:first-child) {
    text-align: right;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
