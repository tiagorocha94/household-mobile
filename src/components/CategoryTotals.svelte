<script lang="ts">
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { iconColorOn } from '../lib/color.ts';
  import { limitMarker } from '../lib/limits.ts';
  import { displayAmount } from '../lib/privacy-display.ts';
  import Amount from './Amount.svelte';
  import { describePercent } from '../lib/pie.ts';
  import { categoryWording } from '../lib/compare-text.ts';
  import type { MonthComparison } from '../lib/compare.ts';
  import type { Direction } from '../lib/types.ts';
  import type { TotalRow } from '../lib/view.ts';
  import Icon from './Icon.svelte';

  interface Props {
    rows: TotalRow[];
    direction: Direction;
    hideAmounts?: boolean;
    /** Shows less: no percentages, and only the categories with an amount until asked for all. */
    simplified?: boolean;
    /** How each category compares with the previous month; the rows say nothing about it without. */
    comparison?: MonthComparison | null;
    /** Called when a row is tapped. Without it the rows are plain, with no arrow. */
    onselect?: (category: string) => void;
  }
  let {
    rows,
    direction,
    hideAmounts = false,
    simplified = false,
    comparison = null,
    onselect,
  }: Props = $props();
  let showAll = $state(false);
  const visible = $derived(simplified && !showAll ? rows.filter((r) => r.cents > 0) : rows);
  const hiddenCount = $derived(rows.length - visible.length);
</script>

{#snippet line(row: TotalRow)}
  <span class="badge" style:background={row.color}>
    <Icon name={row.icon} size={16} color={iconColorOn(row.color)} />
  </span>
  {@const delta = comparison?.categories.get(row.category)}
  {@const wording = delta
    ? categoryWording(delta, direction, comparison!.basis, comparison!.previous, hideAmounts)
    : null}
  <span class="name">
    {categoryLabel(row.category)}
    {#if wording}
      <span
        class="delta"
        class:in={wording.tone === 'better'}
        class:out={wording.tone === 'worse'}
        class:muted={wording.tone === 'flat'}
      >
        {wording.text}
      </span>
    {/if}
  </span>
  {#if !simplified}
    <span class="pct muted">{describePercent(row.percent, row.fraction)}</span>
  {/if}
  <span class="amount"><Amount cents={row.cents} hide={hideAmounts} /></span>
{/snippet}

{#if rows.length > 0}
  <section
    class="totals"
    aria-label={t(direction === 'expense' ? 'totals.expensesBy' : 'totals.incomesBy')}
  >
    <ul>
      {#each visible as row (row.category)}
        <li class:exceeded={row.limit?.exceeded}>
          {#if onselect}
            <button type="button" class="head" onclick={() => onselect(row.category)}>
              {@render line(row)}
              <Icon name="chevron-right" size={16} />
            </button>
          {:else}
            <div class="head">{@render line(row)}</div>
          {/if}
          {#if row.limit}
            {@const marker = hideAmounts ? null : limitMarker(row.cents, row.limit.limitCents)}
            <div
              class="bar"
              role="progressbar"
              aria-label={t('totals.progressLabel', { category: categoryLabel(row.category) })}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={Math.round(row.limit.fill * 100)}
              aria-valuetext={hideAmounts
                ? t('privacy.progressHidden')
                : t('totals.progressText', {
                    used: displayAmount(row.cents, false),
                    limit: displayAmount(row.limit.limitCents, false),
                  })}
            >
              {#if marker === null}
                <div class="fill" style:width="{row.limit.fill * 100}%"></div>
              {:else}
                <!-- Over the limit: the bar is the whole amount, paler up to the limit and solid
                     past it, with a tick where the limit is. -->
                <div class="fill within" style:width="{marker * 100}%"></div>
                <div class="fill past" style:left="{marker * 100}%" style:right="0"></div>
                <div class="tick" style:left="calc({marker * 100}% - 1px)"></div>
              {/if}
            </div>
            <p class="limit">
              {#if row.limit.exceeded}
                <span class="over"
                  >{hideAmounts
                    ? t('privacy.hiddenAmount')
                    : t('totals.over', {
                        amount: displayAmount(row.limit.overCents, false),
                      })}</span
                >
              {:else}
                <span class="muted"
                  >{hideAmounts
                    ? t('privacy.hiddenAmount')
                    : t('totals.limit', {
                        amount: displayAmount(row.limit.limitCents, false),
                      })}</span
                >
              {/if}
            </p>
          {/if}
        </li>
      {/each}
    </ul>
    {#if simplified && (hiddenCount > 0 || showAll)}
      <button class="more" type="button" onclick={() => (showAll = !showAll)}>
        {showAll ? t('totals.showFewer') : t('totals.showAll')}
      </button>
    {/if}
  </section>
{/if}

<style>
  .more {
    display: block;
    margin: var(--space-2) auto 0;
    min-height: 2.75rem;
    padding: var(--space-2) var(--space-3);
    border: none;
    background: none;
    color: var(--muted);
    font-size: 0.9rem;
  }
  .delta {
    display: block;
    overflow: visible;
    white-space: normal;
    text-overflow: clip;
    font-size: 0.8rem;
    font-weight: normal;
  }
  .totals {
    margin: var(--space-3) 0 var(--space-4);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--rule);
  }
  .head {
    width: 100%;
    border: 0;
    background: transparent;
    text-align: left;
    min-height: 2.75rem;
    color: var(--ink);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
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
  /* A long name is cut with an ellipsis so the percentage, the amount and the
     arrow keep their place on every line. */
  .name {
    flex: 1 1 2rem;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .pct {
    flex: none;
    min-width: 3rem;
    text-align: right;
    font-size: 0.9rem;
    white-space: nowrap;
  }
  .amount {
    flex: none;
    margin-left: auto;
    min-width: 6rem;
    text-align: right;
    font-weight: 600;
    white-space: nowrap;
  }
  .bar {
    height: 0.5rem;
    margin-top: var(--space-1);
    border-radius: 0.25rem;
    background: var(--rule);
    position: relative;
  }
  .fill {
    height: 100%;
    background: var(--accent);
    border-radius: 0.25rem 0 0 0.25rem;
  }
  .fill:only-child {
    border-radius: 0.25rem;
  }
  .exceeded .fill {
    background: var(--out);
  }
  /* Past the limit: paler up to it, solid red beyond. */
  .exceeded .within {
    background: color-mix(in srgb, var(--out) 55%, var(--bg));
  }
  .past {
    position: absolute;
    top: 0;
    border-radius: 0 0.25rem 0.25rem 0;
  }
  .tick {
    position: absolute;
    top: -0.2rem;
    width: 2px;
    height: 0.9rem;
    background: var(--ink);
  }
  .limit {
    margin: var(--space-1) 0 0;
    font-size: 0.85rem;
  }
  .over {
    color: var(--out);
    font-weight: 600;
  }
</style>
