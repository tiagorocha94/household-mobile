<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { currentMonth } from '../lib/date.ts';
  import {
    goalsTotals,
    groupGoals,
    paceOf,
    shownBalance,
    type AccountData,
    type Goal,
  } from '../lib/goals.ts';
  import {
    loadGoalsCache,
    readGoals,
    saveGoalsCache,
    type GoalsSnapshot,
  } from '../lib/goals-load.ts';
  import { readStamp } from '../lib/goals-text.ts';
  import { formatMonth } from '../lib/date.ts';
  import { t } from '../lib/i18n/index.ts';
  import { formatCents, formatWholeEuros } from '../lib/money.ts';
  import { menuIcon } from '../lib/navigation.ts';
  import type { Storage } from '../lib/storage/types.ts';
  import { createReader } from '../lib/sync/client.ts';
  import { loadUnsent } from '../lib/unsent-load.ts';
  import { overlayGoals, type Unsent } from '../lib/unsent-overlay.ts';
  import { createServerRead, failureMessage, type ReadFailure } from '../lib/server-read.ts';
  import GoalsMoney from './GoalsMoney.svelte';
  import GoalsSplit from './GoalsSplit.svelte';
  import EmptyState from './EmptyState.svelte';
  import ReadFreshness from './ReadFreshness.svelte';
  import ReadStatus from './ReadStatus.svelte';
  import UnsentNote from './UnsentNote.svelte';
  import Tabs from './Tabs.svelte';
  import Icon from './Icon.svelte';
  import ScreenHeader from './ScreenHeader.svelte';

  interface Props {
    storage: Storage;
    onback: () => void;
    onopen: (id: number) => void;
    /** Called after a read from the server was kept, so the widgets can follow. */
    onsaved?: () => void;
    menu: Snippet;
    /** Simplified view: leaves out the split of where the money is. */
    simplified?: boolean;
  }
  let { storage, onback, onopen, onsaved, menu, simplified = false }: Props = $props();

  const reader = createReader();
  const month = currentMonth();

  let snapshot = $state<GoalsSnapshot | null>(null);
  let unsent = $state<Unsent[]>([]);
  let loading = $state(true);
  let failure = $state<ReadFailure | null>(null);
  /** Which account the chips chose; null for all of them. */
  let accountId = $state<number | null>(null);
  let showCompleted = $state(false);
  let tab = $state<'goals' | 'money'>('goals');

  const read = createServerRead<GoalsSnapshot>({
    storage: () => storage,
    read: (config) => readGoals(reader, config),
    keep: async (answer) => {
      snapshot = answer;
      await saveGoalsCache(storage, answer);
      unsent = await loadUnsent(storage);
      onsaved?.();
    },
    onchange: (state) => {
      loading = state.loading;
      failure = state.failure;
    },
  });
  const refresh = read.refresh;

  onMount(() => {
    void (async () => {
      const [cached, waiting] = await Promise.all([loadGoalsCache(storage), loadUnsent(storage)]);
      snapshot = cached;
      unsent = waiting;
      await refresh();
    })();
  });

  // What the server said, with the deposits not sent yet added (and the note that says so).
  const overlaid = $derived(snapshot ? overlayGoals(snapshot, unsent, month) : null);
  const accounts = $derived(overlaid?.value.accounts ?? []);
  const shown = $derived<AccountData[]>(
    accountId === null ? accounts : accounts.filter((a) => a.account.id === accountId),
  );
  const totals = $derived(goalsTotals(shown, month));
  const groups = $derived(
    groupGoals(
      shown.flatMap((a) => a.goals),
      month,
    ),
  );
  const stamp = $derived(snapshot ? readStamp(snapshot.readAt, new Date()) : null);

  const failureText = (f: ReadFailure) =>
    failureMessage(f, {
      notConnected: t('goals.notConnected'),
      unauthorized: t('goals.unauthorized'),
      offline: t('goals.offline'),
      failed: t('goals.failed'),
    });

  function paceText(goal: Goal): { text: string; tone: 'in' | 'out' | 'muted' } {
    const pace = paceOf(goal);
    const amount = formatCents(Math.abs(pace.differenceCents));
    if (pace.kind === 'ahead') return { text: t('goals.ahead', { amount }), tone: 'in' };
    if (pace.kind === 'behind') return { text: t('goals.behind', { amount }), tone: 'out' };
    return { text: t('goals.onPlan'), tone: 'muted' };
  }
</script>

<main class="screen">
  <ScreenHeader title={t('menu.goals')} {onback} {menu} />

  {#if snapshot === null}
    <ReadStatus
      {loading}
      loadingText={t('goals.loading')}
      failure={failure ? failureText(failure) : ''}
      canRetry={failure !== 'not-connected'}
      onretry={refresh}
    />
  {:else}
    {#if accounts.length > 1}
      <div class="chips" role="group" aria-label={t('goals.account')}>
        <button
          type="button"
          class="chip"
          aria-pressed={accountId === null}
          onclick={() => (accountId = null)}
        >
          {t('goals.allAccounts')}
        </button>
        {#each accounts as a (a.account.id)}
          <button
            type="button"
            class="chip"
            aria-pressed={accountId === a.account.id}
            onclick={() => (accountId = a.account.id)}
          >
            {a.account.name}
          </button>
        {/each}
      </div>
    {/if}

    <Tabs
      label={t('goals.view')}
      value={tab}
      onselect={(v) => (tab = v)}
      options={[
        { value: 'goals', label: t('menu.goals') },
        { value: 'money', label: t('goals.moneyOverTime') },
      ]}
    />

    {#if tab === 'money'}
      <GoalsMoney data={shown} />
    {:else}
      <section aria-labelledby="saved-title" class="hero">
        <p id="saved-title" class="muted label">{t('goals.saved')}</p>
        <p class="big">{formatCents(totals.savedCents)}</p>
        {#if totals.goalCount > 0}
          <p class="muted of">
            {t('goals.ofTarget', {
              target: formatWholeEuros(totals.targetCents),
              count: totals.goalCount,
            })} · <strong>{totals.percent} %</strong>
          </p>
          <div
            class="bar"
            role="progressbar"
            aria-label={t('goals.saved')}
            aria-valuenow={totals.percent}
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div class="fill" style:width="{Math.min(totals.percent, 100)}%"></div>
          </div>
        {/if}
        <div class="stats">
          <div>
            <span class="muted label">{t('goals.free')}</span>
            <strong class:in={totals.freeCents > 0} class:out={totals.freeCents < 0}>
              {formatCents(totals.freeCents)}
            </strong>
          </div>
          <div>
            <span class="muted label">{t('goals.perMonth')}</span>
            <strong>{formatCents(totals.monthlyCents)}</strong>
          </div>
          <div>
            <span class="muted label">{t('goals.inAccounts')}</span>
            <strong>{formatCents(totals.accountsCents)}</strong>
          </div>
        </div>
        <ReadFreshness
          {stamp}
          {loading}
          failure={failure ? failureText(failure) : null}
          onrefresh={refresh}
        />
        <UnsentNote count={overlaid?.count ?? 0} />
      </section>

      {#if !simplified}
        <GoalsSplit data={shown} byAccount={accountId === null && accounts.length > 1} />
      {/if}

      {#if groups.active.length + groups.planned.length + groups.completed.length === 0}
        <EmptyState icon={menuIcon('goals')} title={t('goals.none')} text={t('goals.noneText')} />
      {/if}

      {#if groups.active.length > 0}
        <h2>{t('goals.active')} <span class="muted count">{groups.active.length}</span></h2>
        <ul class="goals">
          {#each groups.active as goal (goal.id)}
            {@const pace = paceOf(goal)}
            {@const hint = paceText(goal)}
            <li>
              <button class="open" type="button" onclick={() => onopen(goal.id)}>
                <div class="line">
                  <strong>{goal.name}</strong>
                  <span>
                    <strong class:out={goal.balanceCents < 0}
                      >{formatCents(goal.balanceCents)}</strong
                    >
                    <span class="muted">/ {formatWholeEuros(goal.targetCents)}</span>
                  </span>
                </div>
                <div class="bar small">
                  <div class="fill" style:width="{Math.min(goal.progressPct, 100)}%"></div>
                  <div class="marker" style:left="{pace.expectedPct}%"></div>
                </div>
                <div class="line sub">
                  <span class="muted">
                    {t('goals.monthOf', { n: goal.elapsedMonths, total: goal.totalMonths })} · {t(
                      'goals.until',
                      { month: formatMonth(goal.endMonth) },
                    )}
                  </span>
                  <span
                    class:in={hint.tone === 'in'}
                    class:out={hint.tone === 'out'}
                    class:muted={hint.tone === 'muted'}
                  >
                    {hint.text}
                  </span>
                </div>
              </button>
            </li>
          {/each}
        </ul>
      {/if}

      {#if groups.planned.length > 0}
        <h2>{t('goals.planned')} <span class="muted count">{groups.planned.length}</span></h2>
        <ul class="goals">
          {#each groups.planned as goal (goal.id)}
            <li>
              <div class="line">
                <strong>{goal.name}</strong>
                <span>
                  {formatCents(goal.balanceCents)}
                  <span class="muted">/ {formatWholeEuros(goal.targetCents)}</span>
                </span>
              </div>
              <div class="line sub muted">
                {t('goals.starts', { month: formatMonth(goal.startMonth), n: goal.totalMonths })}
              </div>
            </li>
          {/each}
        </ul>
      {/if}

      {#if groups.completed.length > 0}
        <button
          class="btn completed"
          type="button"
          aria-expanded={showCompleted}
          onclick={() => (showCompleted = !showCompleted)}
        >
          {t('goals.completed', { count: groups.completed.length })}
          <Icon name={showCompleted ? 'chevron-up' : 'chevron-down'} size={16} />
        </button>
        {#if showCompleted}
          <ul class="goals">
            {#each groups.completed as goal (goal.id)}
              <li>
                <button class="open" type="button" onclick={() => onopen(goal.id)}>
                  <div class="line">
                    <strong>{goal.name}</strong>
                    <span class:in={shownBalance(goal) > 0} class:out={shownBalance(goal) < 0}>
                      {formatCents(shownBalance(goal))}
                    </span>
                  </div>
                  <div class="line sub muted">
                    {formatMonth(goal.endMonth)} · {t('goals.target')}
                    {formatWholeEuros(goal.targetCents)}
                  </div>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
    {/if}
  {/if}
</main>

<style>
  .hero {
    margin-top: var(--space-3);
  }
  .label {
    display: block;
    font-size: 0.8rem;
    margin: 0;
  }
  .big {
    margin: 0;
    font-size: 1.6rem;
    font-weight: 600;
    line-height: 1.2;
  }
  .of {
    margin: var(--space-1) 0 var(--space-2);
    font-size: 0.85rem;
  }
  .bar {
    position: relative;
    height: 0.6rem;
    border-radius: 999px;
    background: var(--rule);
  }
  .bar.small {
    height: 0.5rem;
    margin-top: var(--space-1);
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
  .stats {
    display: flex;
    gap: var(--space-3);
    margin-top: var(--space-3);
  }
  .stats > div {
    flex: 1;
    min-width: 0;
  }
  .stats strong {
    display: block;
    white-space: nowrap;
  }
  h2 {
    margin: var(--space-5) 0 var(--space-1);
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .count {
    font-weight: 400;
  }
  .goals {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .goals li {
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--rule);
  }
  .open {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
  }
  .line {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
  }
  .line.sub {
    margin-top: var(--space-1);
    font-size: 0.8rem;
  }
  .chips {
    display: flex;
    gap: var(--space-2);
    margin: var(--space-3) 0 0;
    flex-wrap: wrap;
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
  .completed {
    margin-top: var(--space-3);
    border-color: transparent;
    color: var(--accent);
    font-weight: 600;
    width: 100%;
  }
</style>
