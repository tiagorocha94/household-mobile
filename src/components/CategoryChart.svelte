<script lang="ts">
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { displayAmount, placeholderAmount } from '../lib/privacy-display.ts';
  import { formatCents } from '../lib/money.ts';
  import { describePercent, pieWedges } from '../lib/pie.ts';
  import type { Direction } from '../lib/types.ts';
  import type { ChartSlice } from '../lib/view.ts';

  interface Props {
    slices: ChartSlice[];
    totalCents: number;
    direction: Direction;
    hideAmounts?: boolean;
  }
  let { slices, totalCents, direction, hideAmounts = false }: Props = $props();

  const SIZE = 160;
  const wedges = $derived(pieWedges(slices, SIZE / 2, SIZE / 2, SIZE / 2 - 2, SIZE / 2 - 30));
  const noun = $derived(t(direction === 'expense' ? 'tabs.expenses' : 'tabs.incomes'));
  const summary = $derived(
    hideAmounts
      ? t('chart.summaryHidden', { type: noun })
      : t('chart.summary', {
          type: noun,
          total: displayAmount(totalCents, false),
          list: slices
            .map((s) => `${categoryLabel(s.category)} ${describePercent(s.percent, s.fraction)}`)
            .join(', '),
        }),
  );
</script>

<figure class="chart">
  <svg viewBox="0 0 {SIZE} {SIZE}" role="img" aria-label={summary}>
    {#each wedges as w (w.category)}
      <path d={w.d} style:--wedge={w.color} fill-rule="evenodd" class="wedge" />
    {/each}
    <text
      x={SIZE / 2}
      y={SIZE / 2}
      class="center-total"
      class:blurred={hideAmounts}
      aria-hidden={hideAmounts ? 'true' : undefined}
      text-anchor="middle"
      dominant-baseline="central"
    >
      {hideAmounts ? placeholderAmount() : formatCents(totalCents)}
    </text>
  </svg>
</figure>

<style>
  .chart {
    display: flex;
    justify-content: center;
    margin: var(--space-4) 0;
  }
  svg {
    width: 10rem;
    height: 10rem;
    flex: none;
  }
  .wedge {
    fill: var(--wedge);
    stroke: var(--bg);
    stroke-width: 2;
  }
  /* A dark category colour would nearly vanish on the dark page, so some white is mixed in
     (DARK_WEDGE_WHITE in src/lib/color.ts: keep the 72% = 100 - 28 in step). */
  :global(:root[data-theme='dark']) .wedge {
    fill: color-mix(in srgb, var(--wedge) 72%, white);
  }
  .center-total {
    font-size: 14px;
    font-weight: 600;
    fill: var(--ink);
  }
  .blurred {
    filter: blur(3px);
    user-select: none;
  }
</style>
