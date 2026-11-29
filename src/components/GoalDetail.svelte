<script lang="ts">
  import { onMount } from 'svelte';
  import { currentMonth, formatMonth } from '../lib/date.ts';
  import {
    goalOverTime,
    overspentCents,
    paceOf,
    shownBalance,
    type Goal,
    type GoalMovement,
  } from '../lib/goals.ts';
  import { loadGoalsCache } from '../lib/goals-load.ts';
  import { t } from '../lib/i18n/index.ts';
  import { formatCents, formatWholeEuros } from '../lib/money.ts';
  import type { Storage } from '../lib/storage/types.ts';
  import GoalChart from './GoalChart.svelte';
  import ScreenHeader from './ScreenHeader.svelte';

  interface Props {
    storage: Storage;
    id: number;
    onback: () => void;
  }
  let { storage, id, onback }: Props = $props();

  const month = currentMonth();
  let found = $state<{ goal: Goal; movements: GoalMovement[] | undefined } | null>(null);
  let loaded = $state(false);

  onMount(() => {
    void (async () => {
      const snapshot = await loadGoalsCache(storage);
      for (const a of snapshot?.accounts ?? []) {
        const goal = a.goals.find((g) => g.id === id);
        if (goal) found = { goal, movements: a.movements?.[id] };
      }
      loaded = true;
    })();
  });

  const pace = $derived(found ? paceOf(found.goal) : null);
  const months = $derived(
    found?.movements ? goalOverTime(found.goal, found.movements, month) : null,
  );
  const amount = (cents: number) => formatCents(Math.abs(cents));
</script>

<main class="screen">
  <ScreenHeader title={found?.goal.name ?? t('menu.goals')} {onback} />

  {#if !loaded}
    <p class="muted" role="status">{t('goals.loading')}</p>
  {:else if !found || !pace}
    <p class="muted" role="alert">{t('goals.goalGone')}</p>
  {:else}
    {@const goal = found.goal}
    {@const balance = shownBalance(goal)}
    {@const closed = goal.status === 'completed' && goal.closingBalanceCents !== null}
    {@const over = overspentCents(goal)}
    {#if closed}<p class="muted line">{t('goals.closingBalance')}</p>{/if}
    <p class="big" class:in={balance > 0} class:out={balance < 0}>
      {formatCents(balance)}
      <span class="muted of">/ {formatWholeEuros(goal.targetCents)} · {goal.progressPct} %</span>
    </p>
    <p class="muted line">
      {t('goals.target')}
      {formatWholeEuros(goal.targetCents)} · {t('goals.monthlyAllocation')}
      {formatCents(goal.monthlyAllocationCents)}
    </p>
    {#if over > 0}
      <p class="warning" role="note">
        <strong>{t('goals.overTargetTitle')}</strong>
        {t('goals.overTargetBody', {
          spent: formatCents(goal.expensesCents),
          target: formatCents(goal.targetCents),
          over: formatCents(over),
        })}
      </p>
    {/if}
    <div
      class="bar"
      role="progressbar"
      aria-label={goal.name}
      aria-valuenow={goal.progressPct}
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <div class="fill" style:width="{Math.min(goal.progressPct, 100)}%"></div>
      <div class="marker" style:left="{pace.expectedPct}%"></div>
    </div>
    <p class="muted line">
      {t('goals.monthOf', { n: goal.elapsedMonths, total: goal.totalMonths })} ·
      {t('goals.until', { month: formatMonth(goal.endMonth) })}
    </p>
    <p
      class="pace"
      class:in={pace.kind === 'ahead'}
      class:out={pace.kind === 'behind'}
      class:muted={pace.kind === 'onPlan'}
    >
      {#if pace.kind === 'ahead'}{t('goals.ahead', { amount: amount(pace.differenceCents) })}
      {:else if pace.kind === 'behind'}{t('goals.behind', { amount: amount(pace.differenceCents) })}
      {:else}{t('goals.onPlan')}{/if}
    </p>

    <h2>{t('goals.overTime')}</h2>
    {#if months}
      <GoalChart {months} targetCents={goal.targetCents} closingCents={closed ? balance : null} />
    {:else}
      <p class="muted">{t('goals.noHistory')}</p>
    {/if}

    <h2>{t('goals.numbers')}</h2>
    <dl class="facts">
      <div>
        <dt class="muted">{t(closed ? 'goals.allocatedClosed' : 'goals.allocated')}</dt>
        <dd>{formatCents(goal.allocatedCents)}</dd>
      </div>
      <div>
        <dt class="muted">{t('goals.spent')}</dt>
        <dd>{formatCents(goal.expensesCents)}</dd>
      </div>
    </dl>
  {/if}
</main>

<style>
  .big {
    margin: var(--space-3) 0 var(--space-2);
    font-size: 1.6rem;
    font-weight: 600;
  }
  .of {
    font-size: 0.9rem;
    font-weight: 400;
  }
  .big.in {
    color: var(--in);
  }
  .big.out {
    color: var(--out);
  }
  .warning {
    margin: var(--space-3) 0 0;
    padding: var(--space-2) var(--space-3);
    border-left: 3px solid var(--out);
    background: color-mix(in srgb, var(--out) 10%, var(--bg));
    font-size: 0.9rem;
  }
  .warning strong {
    display: block;
    color: var(--out);
  }
  .bar {
    position: relative;
    height: 0.6rem;
    border-radius: 999px;
    background: var(--rule);
  }
  .fill {
    height: 100%;
    border-radius: 999px;
    background: var(--accent);
  }
  .marker {
    position: absolute;
    top: -3px;
    width: 2px;
    height: calc(100% + 6px);
    background: var(--ink);
  }
  .line {
    margin: var(--space-2) 0 0;
    font-size: 0.85rem;
  }
  .pace {
    margin: var(--space-1) 0 0;
    font-weight: 600;
  }
  h2 {
    margin: var(--space-5) 0 var(--space-1);
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.04em;
    text-transform: uppercase;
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
