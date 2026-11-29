<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import { periodLabel } from '../lib/date.ts';
  import { formatCents, formatWholeEuros } from '../lib/money.ts';
  import { barLayout, type PeriodTotals } from '../lib/series.ts';

  interface Props {
    series: PeriodTotals[];
    /** The period to mark, if any. */
    selected?: string | null;
    /** Called with the period whose bars were tapped. Without it the bars are not tappable. */
    onselect?: (period: string) => void;
  }
  let { series, selected = null, onselect }: Props = $props();

  const WIDTH = 360;
  const HEIGHT = 200;
  const TOP = 8;
  const layout = $derived(
    barLayout(series, WIDTH, HEIGHT, { left: 52, right: 6, top: TOP, bottom: 24 }),
  );
  const summary = $derived(
    t('bars.summary', {
      list: series
        .map((s) =>
          t('bars.item', {
            label: periodLabel(s.period),
            income: formatCents(s.incomeCents),
            expenses: formatCents(s.expenseCents),
            balance: formatCents(s.netCents),
          }),
        )
        .join('; '),
    }),
  );
</script>

<figure class="chart">
  <svg viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label={summary}>
    {#each layout.ticks as t (t.cents)}
      <line x1={layout.plotLeft} x2={layout.plotRight} y1={t.y} y2={t.y} class="grid" />
      <text
        x={layout.plotLeft - 6}
        y={t.y}
        class="axis"
        text-anchor="end"
        dominant-baseline="central"
      >
        {formatWholeEuros(t.cents)}
      </text>
    {/each}
    {#each series as s, i (s.period)}
      {@const slot = (layout.plotRight - layout.plotLeft) / series.length}
      {#if s.period === selected}
        <rect
          x={layout.centers[i] - slot / 2 + 1}
          y={TOP}
          width={slot - 2}
          height={layout.floorY - TOP}
          class="mark"
          rx="4"
        />
      {/if}
    {/each}
    {#each layout.bars as b (b.period + b.kind)}
      <rect x={b.x} y={b.y} width={b.width} height={b.height} class={b.kind} rx="1.5" />
    {/each}
    {#each series as s, i (s.period)}
      <text
        x={layout.centers[i]}
        y={HEIGHT - 8}
        class="axis"
        class:chosen={s.period === selected}
        text-anchor="middle"
      >
        {periodLabel(s.period)}
      </text>
    {/each}
    {#if onselect}
      <!-- Invisible tap targets over each month; the table below offers the same choice to keyboards. -->
      {#each series as s, i (s.period)}
        {@const slot = (layout.plotRight - layout.plotLeft) / series.length}
        <rect
          x={layout.centers[i] - slot / 2}
          y={TOP}
          width={slot}
          height={HEIGHT - TOP}
          class="hit"
          aria-hidden="true"
          data-period={s.period}
          onclick={() => onselect(s.period)}
        />
      {/each}
    {/if}
  </svg>
  <figcaption class="key">
    <span><span class="swatch income"></span>{t('graphs.colIncome')}</span>
    <span><span class="swatch expense"></span>{t('graphs.colExpenses')}</span>
    <span><span class="swatch balance"></span>{t('graphs.colBalance')}</span>
  </figcaption>
</figure>

<style>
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
    stroke-width: 1;
  }
  .axis {
    font-size: 9px;
    fill: var(--muted);
  }
  .mark {
    fill: var(--accent);
    opacity: 0.1;
  }
  .axis.chosen {
    fill: var(--ink);
    font-weight: 600;
  }
  .hit {
    fill: transparent;
    cursor: pointer;
  }
  rect.income {
    fill: var(--in);
  }
  rect.expense {
    fill: var(--out);
  }
  rect.balance {
    fill: var(--balance);
  }
  .key {
    display: flex;
    gap: var(--space-4);
    justify-content: center;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .swatch {
    display: inline-block;
    width: 0.8rem;
    height: 0.8rem;
    margin-right: var(--space-1);
    border-radius: 2px;
    vertical-align: -0.1rem;
  }
  .swatch.income {
    background: var(--in);
  }
  .swatch.expense {
    background: var(--out);
  }
  .swatch.balance {
    background: var(--balance);
  }
</style>
