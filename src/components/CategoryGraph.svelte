<script lang="ts">
  import type { Category } from '../lib/categories.ts';
  import {
    categoryBarLayout,
    categoryRows,
    categorySeries,
    categoryStats,
    changeTone,
    splitCategories,
  } from '../lib/category-view.ts';
  import { iconColorOn } from '../lib/color.ts';
  import { monthsOfYear, currentMonth, periodLabel } from '../lib/date.ts';
  import { firstMonth, monthsFrom } from '../lib/series.ts';
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { formatCents, formatWholeEuros } from '../lib/money.ts';
  import type { Direction, Movement } from '../lib/types.ts';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';
  import TypeTabs from './TypeTabs.svelte';

  interface Props {
    movements: readonly Movement[];
    categories: readonly Category[];
    /** The picked category's name. */
    category: string;
    onpick: (name: string) => void;
    year: number;
  }
  let { movements, categories, category, onpick, year }: Props = $props();

  const WIDTH = 360;
  const HEIGHT = 200;
  const MARGIN = { left: 52, right: 6, top: 8, bottom: 24 };

  const now = currentMonth();
  const picked = $derived(categories.find((c) => c.name === category));
  const direction = $derived<Direction>(picked?.direction ?? 'expense');
  const color = $derived(picked?.color ?? 'var(--muted)');

  // The months before the first movement of any category are not shown or averaged.
  const series = $derived(
    categorySeries(movements, category, monthsFrom(monthsOfYear(year), firstMonth(movements))),
  );
  const stats = $derived(categoryStats(series, now));
  const rows = $derived(categoryRows(series, now));
  const layout = $derived(categoryBarLayout(series, stats.averageCents, WIDTH, HEIGHT, MARGIN));
  const summary = $derived(
    t('graphs.categorySummary', {
      category: categoryLabel(category),
      list: series.map((s) => `${periodLabel(s.period)} ${formatCents(s.cents)}`).join('; '),
    }),
  );

  let choosing = $state(false);
  let sheetDirection = $state<Direction>('expense');
  let showSwitchedOff = $state(false);
  const choices = $derived(splitCategories(categories, sheetDirection));
  const offered = $derived(
    showSwitchedOff ? [...choices.active, ...choices.switchedOff] : choices.active,
  );

  function open() {
    sheetDirection = direction;
    // A switched-off category that is shown now stays reachable in its list.
    showSwitchedOff = picked?.enabled === false;
    choosing = true;
  }

  function pick(name: string) {
    onpick(name);
    choosing = false;
  }

  function change(percent: number | null) {
    return percent === null
      ? '—'
      : `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent)} %`;
  }
</script>

<button type="button" class="picker" onclick={open} aria-haspopup="dialog">
  {#if picked}
    <span class="badge" style:background={picked.color}>
      <Icon name={picked.icon} size={16} color={iconColorOn(picked.color)} />
    </span>
  {/if}
  <span class="what">
    <strong>{categoryLabel(category)}</strong>
    <span class="muted kind">
      {t(direction === 'income' ? 'graphs.incomeCategory' : 'graphs.expenseCategory')}
    </span>
  </span>
  <Icon name="chevron-down" size={24} />
</button>

<figure class="chart">
  <svg viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label={summary}>
    {#each layout.ticks as tick (tick.cents)}
      <line x1={layout.plotLeft} x2={layout.plotRight} y1={tick.y} y2={tick.y} class="grid" />
      <text
        x={layout.plotLeft - 6}
        y={tick.y}
        class="axis"
        text-anchor="end"
        dominant-baseline="central"
      >
        {formatWholeEuros(tick.cents)}
      </text>
    {/each}
    {#each layout.bars as bar (bar.period)}
      <rect
        x={bar.x}
        y={bar.y}
        width={bar.width}
        height={bar.height}
        rx="1.5"
        style:fill={color}
        class:open={bar.period === now}
      />
    {/each}
    {#if layout.averageY !== null}
      <line
        x1={layout.plotLeft}
        x2={layout.plotRight}
        y1={layout.averageY}
        y2={layout.averageY}
        class="average"
      />
    {/if}
    {#each series as s, i (s.period)}
      <text x={layout.centers[i]} y={HEIGHT - 8} class="axis" text-anchor="middle">
        {periodLabel(s.period)}
      </text>
    {/each}
  </svg>
  <figcaption class="key muted">{t('graphs.categoryKey')}</figcaption>
</figure>

<div class="scroll" role="region" aria-label={t('graphs.categoryCaption')}>
  <table>
    <caption class="sr-only">{t('graphs.categoryCaption')}</caption>
    <thead>
      <tr>
        <th scope="col">{t('graphs.colMonth')}</th>
        <th scope="col">{t('graphs.colAmount')}</th>
        <th scope="col">{t('graphs.colChange')}</th>
      </tr>
    </thead>
    <tbody>
      {#each rows as row (row.period)}
        <tr>
          <th scope="row">
            {periodLabel(row.period)}{#if row.open}{' '}<span class="muted"
                >{t('graphs.soFar')}</span
              >{/if}
          </th>
          <td class="num">{formatCents(row.cents)}</td>
          <td
            class="num"
            class:in={row.changePercent !== null &&
              changeTone(row.changePercent, direction) === 'better'}
            class:out={row.changePercent !== null &&
              changeTone(row.changePercent, direction) === 'worse'}
          >
            {change(row.changePercent)}
          </td>
        </tr>
      {/each}
    </tbody>
    <tfoot>
      <tr>
        <th scope="row">{t('graphs.totalYear', { year })}</th>
        <td class="num">{formatCents(stats.totalCents)}</td>
        <td></td>
      </tr>
      <tr>
        <th scope="row">{t('graphs.average')}</th>
        <td class="num">{stats.averageCents === null ? '—' : formatCents(stats.averageCents)}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>
</div>
<p class="muted note">{t('graphs.categoryNote')}</p>

{#if choosing}
  <Sheet title={t('graphs.chooseCategory')} onclose={() => (choosing = false)}>
    <TypeTabs
      tab={sheetDirection}
      ontab={(d) => {
        sheetDirection = d;
        showSwitchedOff = false;
      }}
    />
    <div class="grid" role="radiogroup" aria-label={t('graphs.chooseCategory')}>
      {#each offered as c (c.name)}
        <button
          type="button"
          role="radio"
          class="cat"
          class:picked={c.name === category}
          class:off={c.enabled === false}
          aria-checked={c.name === category}
          onclick={() => pick(c.name)}
        >
          <span class="badge big" style:background={c.color}>
            <Icon name={c.icon} size={20} color={iconColorOn(c.color)} />
          </span>
          <span class="name">{categoryLabel(c.name)}</span>
        </button>
      {/each}
    </div>
    {#if choices.switchedOff.length > 0 && picked?.enabled !== false}
      <button
        type="button"
        class="btn more"
        aria-expanded={showSwitchedOff}
        onclick={() => (showSwitchedOff = !showSwitchedOff)}
      >
        {t(showSwitchedOff ? 'graphs.hideSwitchedOff' : 'graphs.showSwitchedOff')}
        <Icon name={showSwitchedOff ? 'chevron-up' : 'chevron-down'} size={16} />
      </button>
    {/if}
    <p class="muted note">{t('graphs.switchedOffHelp')}</p>
  </Sheet>
{/if}

<style>
  .picker {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 3.5rem;
    margin-top: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
    background: transparent;
    color: var(--ink);
    text-align: left;
  }
  .what {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .kind {
    font-size: 0.85rem;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.8rem;
    height: 1.8rem;
    border-radius: 50%;
    flex: none;
  }
  .badge.big {
    width: 2.25rem;
    height: 2.25rem;
  }
  .chart {
    margin: var(--space-3) 0;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .grid {
    stroke: var(--rule);
  }
  svg .grid {
    stroke-width: 1;
  }
  .axis {
    font-size: 9px;
    fill: var(--muted);
  }
  .average {
    stroke: var(--ink);
    stroke-width: 1;
    stroke-dasharray: 4 3;
  }
  rect.open {
    opacity: 0.55;
  }
  .key,
  .note {
    margin: var(--space-1) 0;
    font-size: 0.8rem;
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
  thead th:not(:first-child) {
    text-align: right;
  }
  tbody th,
  tfoot th,
  tfoot td {
    font-weight: 600;
  }
  .num {
    text-align: right;
    white-space: nowrap;
    padding-left: var(--space-2);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  div.grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
    margin-top: var(--space-3);
  }
  .cat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    min-width: 0;
    padding: var(--space-2) 2px;
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
    background: transparent;
    color: var(--ink);
    font-size: 0.8rem;
  }
  .cat.picked {
    border: 2px solid var(--accent);
    font-weight: 600;
  }
  .cat.off {
    opacity: 0.6;
  }
  .name {
    min-width: 0;
    max-width: 100%;
    overflow-wrap: break-word;
    text-align: center;
  }
  .more {
    margin-top: var(--space-2);
    border-color: transparent;
    color: var(--accent);
    font-weight: 600;
  }
</style>
