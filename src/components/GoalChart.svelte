<script lang="ts">
  import { formatMonthShort } from '../lib/date.ts';
  import type { GoalMonth } from '../lib/goals.ts';
  import { t } from '../lib/i18n/index.ts';
  import { formatCents, formatWholeEuros } from '../lib/money.ts';

  interface Props {
    months: readonly GoalMonth[];
    targetCents: number;
    /** What a completed goal closed with, shown at the end of the line. */
    closingCents?: number | null;
  }
  let { months, targetCents, closingCents = null }: Props = $props();

  const WIDTH = 360;
  const HEIGHT = 190;
  const LEFT = 52;
  const RIGHT = 10;
  const TOP = 10;
  const BOTTOM = 24;

  const layout = $derived.by(() => {
    const saved = months.flatMap((m) => (m.savedCents === null ? [] : [m.savedCents]));
    const high = Math.max(targetCents, ...saved, 1);
    const low = Math.min(0, ...saved);
    const span = Math.max(high - low, 1);
    const y = (cents: number) => TOP + ((high - cents) / (span || 1)) * (HEIGHT - TOP - BOTTOM);
    const x = (i: number) =>
      LEFT + (months.length <= 1 ? 0 : (i / (months.length - 1)) * (WIDTH - LEFT - RIGHT));
    const every = Math.max(1, Math.ceil(months.length / 6));
    const known = months.flatMap((m, i) =>
      m.savedCents === null ? [] : [`${x(i).toFixed(1)},${y(m.savedCents).toFixed(1)}`],
    );
    return {
      high,
      zero: y(0),
      plan: months.map((m, i) => `${x(i).toFixed(1)},${y(m.planCents).toFixed(1)}`).join(' '),
      saved: known.join(' '),
      lastSaved: known.at(-1)?.split(',').map(Number) ?? null,
      labels: months.flatMap((m, i) =>
        i % every === 0 || i === months.length - 1
          ? [{ x: x(i), text: formatMonthShort(m.month) }]
          : [],
      ),
    };
  });

  const summary = $derived(
    t('goals.chartSummary', {
      list: months
        .map(
          (m) =>
            `${formatMonthShort(m.month)} ${
              m.savedCents === null ? '–' : formatCents(m.savedCents)
            } / ${formatCents(m.planCents)}`,
        )
        .join('; '),
    }),
  );
</script>

<figure class="chart">
  <svg viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label={summary}>
    <text x={LEFT - 6} y={TOP + 4} class="axis" text-anchor="end">
      {formatWholeEuros(layout.high)}
    </text>
    <line x1={LEFT} x2={WIDTH - RIGHT} y1={layout.zero} y2={layout.zero} class="grid" />
    <text x={LEFT - 6} y={layout.zero} class="axis" text-anchor="end" dominant-baseline="central">
      0
    </text>
    <polyline points={layout.plan} class="plan" />
    {#if layout.saved}
      <polyline points={layout.saved} class="saved" />
    {/if}
    {#if layout.lastSaved}
      <circle cx={layout.lastSaved[0]} cy={layout.lastSaved[1]} r="3.5" class="now" />
      {#if closingCents !== null}
        <text
          x={layout.lastSaved[0] - 6}
          y={layout.lastSaved[1] - 10}
          class="axis note"
          text-anchor="end"
        >
          {t('goals.chartClosed', { amount: formatCents(closingCents) })}
        </text>
      {/if}
    {/if}
    {#each layout.labels as l (l.x)}
      <text x={l.x} y={HEIGHT - 8} class="axis" text-anchor="middle">{l.text}</text>
    {/each}
  </svg>
  <figcaption class="key">
    <span><span class="swatch saved"></span>{t('goals.keySaved')}</span>
    <span><span class="swatch plan"></span>{t('goals.keyPlan')}</span>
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
  .note {
    fill: var(--ink);
  }
  .grid {
    stroke: var(--rule);
    stroke-width: 1;
  }
  .axis {
    font-size: 9px;
    fill: var(--muted);
  }
  polyline {
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .saved {
    stroke: var(--accent);
    stroke-width: 2.5;
  }
  .plan {
    stroke: var(--muted);
    stroke-width: 1.5;
    stroke-dasharray: 4 3;
  }
  .now {
    fill: var(--accent);
  }
  .key {
    display: flex;
    gap: var(--space-3);
    font-size: 0.8rem;
    color: var(--muted);
  }
  .swatch {
    display: inline-block;
    width: 1rem;
    margin-right: var(--space-1);
    vertical-align: middle;
    border-top: 3px solid var(--accent);
  }
  .swatch.plan {
    border-top: 2px dashed var(--muted);
  }
</style>
