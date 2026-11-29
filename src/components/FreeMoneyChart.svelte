<script lang="ts">
  import { formatMonthShort } from '../lib/date.ts';
  import { t } from '../lib/i18n/index.ts';
  import { formatCents, formatWholeEuros } from '../lib/money.ts';
  import type { ProjectionMonth } from '../lib/goals.ts';

  interface Props {
    months: readonly ProjectionMonth[];
  }
  let { months }: Props = $props();

  const WIDTH = 360;
  const HEIGHT = 180;
  const LEFT = 52;
  const RIGHT = 6;
  const TOP = 8;
  const BOTTOM = 24;

  const layout = $derived.by(() => {
    const values = months.map((m) => m.unallocatedCents);
    const high = Math.max(0, ...values);
    const low = Math.min(0, ...values);
    const span = Math.max(high - low, 1);
    const plotHeight = HEIGHT - TOP - BOTTOM;
    const y = (cents: number) => TOP + ((high - cents) / span) * plotHeight;
    const slot = (WIDTH - LEFT - RIGHT) / Math.max(months.length, 1);
    // Every few months get a label so they never run into each other.
    const every = Math.max(1, Math.ceil(months.length / 6));
    return {
      zero: y(0),
      top: high,
      bottom: low,
      bars: months.map((m, i) => {
        const a = y(Math.max(m.unallocatedCents, 0));
        const b = y(Math.min(m.unallocatedCents, 0));
        return {
          month: m.month,
          x: LEFT + i * slot + slot * 0.15,
          width: slot * 0.7,
          y: a,
          height: Math.max(b - a, 1),
          short: m.unallocatedCents < 0,
          projected: m.isProjection,
          label: i % every === 0 ? formatMonthShort(m.month) : null,
          cx: LEFT + i * slot + slot / 2,
        };
      }),
    };
  });

  const summary = $derived(
    t('goals.freeChartSummary', {
      list: months
        .map((m) => `${formatMonthShort(m.month)} ${formatCents(m.unallocatedCents)}`)
        .join('; '),
    }),
  );
</script>

<figure class="chart">
  <svg viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label={summary}>
    <text x={LEFT - 6} y={TOP + 4} class="axis" text-anchor="end">
      {formatWholeEuros(layout.top)}
    </text>
    {#if layout.bottom < 0}
      <text x={LEFT - 6} y={HEIGHT - BOTTOM} class="axis" text-anchor="end">
        {formatWholeEuros(layout.bottom)}
      </text>
    {/if}
    <line x1={LEFT} x2={WIDTH - RIGHT} y1={layout.zero} y2={layout.zero} class="grid" />
    <text x={LEFT - 6} y={layout.zero} class="axis" text-anchor="end" dominant-baseline="central">
      0
    </text>
    {#each layout.bars as b (b.month)}
      <rect
        x={b.x}
        y={b.y}
        width={b.width}
        height={b.height}
        rx="1.5"
        class:short={b.short}
        class:projected={b.projected}
        class="bar"
      />
      {#if b.label}
        <text x={b.cx} y={HEIGHT - 8} class="axis" text-anchor="middle">{b.label}</text>
      {/if}
    {/each}
  </svg>
  <figcaption class="key">
    <span><span class="swatch free"></span>{t('goals.keyFree')}</span>
    <span><span class="swatch short"></span>{t('goals.keyShort')}</span>
    <span><span class="swatch projected"></span>{t('goals.keyPlanned')}</span>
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
  .bar {
    fill: var(--in);
  }
  .bar.short {
    fill: var(--out);
  }
  .bar.projected {
    opacity: 0.45;
  }
  .key {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    font-size: 0.8rem;
    color: var(--muted);
  }
  .swatch {
    display: inline-block;
    width: 0.7rem;
    height: 0.7rem;
    margin-right: var(--space-1);
    border-radius: 2px;
    background: var(--in);
  }
  .swatch.short {
    background: var(--out);
  }
  .swatch.projected {
    opacity: 0.45;
  }
</style>
