<script lang="ts">
  import { formatMonth } from '../lib/date.ts';
  import { firstShortfall, sumProjections, type AccountData } from '../lib/goals.ts';
  import { t } from '../lib/i18n/index.ts';
  import { formatCents } from '../lib/money.ts';
  import FreeMoneyChart from './FreeMoneyChart.svelte';

  interface Props {
    /** The accounts to add up: all of them, or the one the chips chose. */
    data: readonly AccountData[];
  }
  let { data }: Props = $props();

  const months = $derived(sumProjections(data.map((d) => d.projection ?? [])));
  const shortfall = $derived(firstShortfall(months));
  const deposit = $derived(data.reduce((sum, d) => sum + d.account.monthlyDepositCents, 0));
  const lastEnd = $derived(
    data
      .flatMap((d) => d.goals)
      .filter((g) => g.status === 'active')
      .map((g) => g.endMonth)
      .sort()
      .at(-1) ?? null,
  );
</script>

<section aria-labelledby="free-title">
  <h2 id="free-title">{t('goals.freeEachMonth')}</h2>
  {#if months.length === 0}
    <p class="muted">{t('goals.noProjection')}</p>
  {:else}
    <FreeMoneyChart {months} />
    <p class="muted note">{t('goals.freeChartNote')}</p>

    <h2>{t('goals.nextMonths')}</h2>
    {#if shortfall}
      <p class="callout" role="status">
        <strong class="out">
          {t('goals.shortIn', {
            month: formatMonth(shortfall.month),
            amount: formatCents(shortfall.cents),
          })}
        </strong>
        <span class="muted">{t('goals.shortWhy')}</span>
      </p>
    {:else}
      <p class="callout in" role="status">{t('goals.noShortfall')}</p>
    {/if}
    <dl class="facts">
      <div>
        <dt class="muted">{t('goals.depositAssumed')}</dt>
        <dd>{t('goals.perMonthAmount', { amount: formatCents(deposit) })}</dd>
      </div>
      {#if lastEnd}
        <div>
          <dt class="muted">{t('goals.goalsEnd')}</dt>
          <dd>{formatMonth(lastEnd)}</dd>
        </div>
      {/if}
    </dl>
  {/if}
</section>

<style>
  h2 {
    margin: var(--space-4) 0 var(--space-1);
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .note {
    font-size: 0.8rem;
    margin: 0;
  }
  .callout {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: var(--space-2) 0;
    padding: var(--space-3);
    border: 1px solid var(--rule);
    border-radius: 0.5rem;
  }
  .facts {
    margin: 0;
  }
  .facts div {
    display: flex;
    justify-content: space-between;
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--rule);
  }
  .facts dt,
  .facts dd {
    margin: 0;
  }
</style>
