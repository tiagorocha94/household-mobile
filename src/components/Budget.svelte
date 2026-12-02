<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import {
    loadBudgetCache,
    type BudgetSnapshot,
    readBudget,
    saveBudgetSnapshot,
    type BudgetCache,
  } from '../lib/budget-load.ts';
  import { planView, spentView } from '../lib/budget.ts';
  import { currentMonth, formatMonth } from '../lib/date.ts';
  import { readStamp } from '../lib/goals-text.ts';
  import { categoryLabel, groupLabel, t } from '../lib/i18n/index.ts';
  import { formatCents, formatWholeEuros } from '../lib/money.ts';
  import { menuIcon } from '../lib/navigation.ts';
  import { pieWedges } from '../lib/pie.ts';
  import type { Storage } from '../lib/storage/types.ts';
  import { createReader } from '../lib/sync/client.ts';
  import { loadUnsent } from '../lib/unsent-load.ts';
  import { overlayBudget, type Unsent } from '../lib/unsent-overlay.ts';
  import { createServerRead, failureMessage, type ReadFailure } from '../lib/server-read.ts';
  import Icon from './Icon.svelte';
  import EmptyState from './EmptyState.svelte';
  import ReadFreshness from './ReadFreshness.svelte';
  import ReadStatus from './ReadStatus.svelte';
  import UnsentNote from './UnsentNote.svelte';
  import MonthPicker from './MonthPicker.svelte';
  import ScreenHeader from './ScreenHeader.svelte';
  import Tabs from './Tabs.svelte';

  interface Props {
    storage: Storage;
    onback: () => void;
    menu: Snippet;
    /** Simplified view: only what was spent, without the plan tab. */
    simplified?: boolean;
  }
  let { storage, onback, menu, simplified = false }: Props = $props();

  const reader = createReader();

  let month = $state(currentMonth());
  let cache = $state<BudgetCache>({});
  let unsent = $state<Unsent[]>([]);
  let loading = $state(true);
  let failure = $state<ReadFailure | null>(null);
  let chosen = $state<'spent' | 'plan'>('spent');
  const tab = $derived(simplified ? 'spent' : chosen);
  /** The group whose categories are shown, by name. */
  let opened = $state<string | null>(null);
  const read = createServerRead<BudgetSnapshot>({
    storage: () => storage,
    read: (config) => readBudget(reader, config, month),
    // An answer for a month no longer shown is still kept; only the newest read changes the screen.
    keep: async (answer) => {
      cache = { ...cache, [answer.budget.month]: answer };
      await saveBudgetSnapshot(storage, answer);
      unsent = await loadUnsent(storage);
    },
    onchange: (state) => {
      loading = state.loading;
      failure = state.failure;
    },
  });
  const refresh = read.refresh;

  function choose(next: string) {
    month = next;
    opened = null;
    read.clearFailure();
    void refresh();
  }

  onMount(() => {
    void (async () => {
      const [cached, waiting] = await Promise.all([loadBudgetCache(storage), loadUnsent(storage)]);
      cache = cached;
      unsent = waiting;
      await refresh();
    })();
  });

  const snapshot = $derived(cache[month] ?? null);
  // What the server said, with the movements not sent yet added (and the note that says so).
  const overlaid = $derived(snapshot ? overlayBudget(snapshot.budget, unsent) : null);
  const budget = $derived(overlaid?.value ?? null);
  const spent = $derived(budget ? spentView(budget) : null);
  const plan = $derived(budget ? planView(budget) : null);
  const stamp = $derived(snapshot ? readStamp(snapshot.readAt, new Date()) : null);

  const SIZE = 160;
  const wedges = $derived(
    spent ? pieWedges(spent.slices, SIZE / 2, SIZE / 2, SIZE / 2 - 2, 50) : [],
  );

  function rowName(row: { kind: string; name: string }): string {
    if (row.kind === 'leftover') return t('budget.leftover');
    if (row.kind === 'over') return t('budget.overIncome');
    return groupLabel(row.name);
  }

  const donutLabel = $derived(
    spent
      ? t('budget.donut', {
          list: spent.rows.map((r) => `${rowName(r)} ${r.percent} %`).join(', '),
        })
      : '',
  );

  /** The ring's centre: what it says, how much, and the line under it. */
  const centre = $derived.by(() => {
    if (!spent || !budget) return null;
    const percent = (cents: number) => Math.round((cents * 100) / Math.max(budget.incomeCents, 1));
    if (spent.leftoverCents > 0) {
      return {
        label: t('budget.leftOver'),
        amount: formatWholeEuros(spent.leftoverCents),
        line: t('budget.ofIncome', { percent: percent(spent.leftoverCents) }),
        over: false,
      };
    }
    if (spent.overCents > 0) {
      return {
        label: t('budget.overIncomeBy'),
        amount: formatWholeEuros(spent.overCents),
        line: t('budget.ofIncome', { percent: percent(spent.overCents) }),
        over: true,
      };
    }
    return {
      label: t('budget.spentSoFar'),
      amount: formatWholeEuros(budget.expenseCents),
      line:
        spent.base === 'income'
          ? t('budget.ofIncome', { percent: 100 })
          : t('budget.ofSpending', { percent: 100 }),
      over: false,
    };
  });

  const failureText = (f: ReadFailure) =>
    failureMessage(f, {
      notConnected: t('budget.notConnected'),
      unauthorized: t('budget.unauthorized'),
      offline: t('budget.offline'),
      failed: t('budget.failed'),
    });

  function difference(net: number): string {
    return net > 0 ? `+${formatCents(net)}` : formatCents(net);
  }
</script>

<main class="screen">
  <ScreenHeader title={t('budget.title')} {onback} {menu} />
  <MonthPicker {month} onchange={choose} />

  {#if budget === null}
    <ReadStatus
      {loading}
      loadingText={t('budget.loading')}
      failure={failure ? failureText(failure) : ''}
      canRetry={failure !== 'not-connected'}
      onretry={refresh}
    />
  {:else if spent}
    <section class="totals" aria-label={t('budget.title')}>
      <div>
        <span class="muted label">{t('budget.income')}</span>
        <strong class:in={budget.incomeCents > 0} class:muted={budget.incomeCents === 0}>
          {formatCents(budget.incomeCents)}
        </strong>
      </div>
      <div>
        <span class="muted label">{t('budget.expenses')}</span>
        <strong class:out={budget.expenseCents > 0}>{formatCents(budget.expenseCents)}</strong>
      </div>
      <div>
        <span class="muted label">{t('budget.difference')}</span>
        {#if budget.incomeCents === 0}
          <strong class="muted">–</strong>
        {:else}
          <strong class:in={budget.netCents > 0} class:out={budget.netCents < 0}>
            {difference(budget.netCents)}
          </strong>
        {/if}
      </div>
    </section>

    <ReadFreshness
      {stamp}
      {loading}
      failure={failure ? failureText(failure) : null}
      onrefresh={refresh}
    />
    <UnsentNote count={overlaid?.count ?? 0} />

    {#if budget.groups.length === 0}
      <EmptyState icon={menuIcon('budget')} title={t('budget.noGroups')} />
    {:else if spent.empty}
      <EmptyState icon={menuIcon('budget')} title={t('budget.nothing')} />
    {:else}
      {#if !simplified}
        <Tabs
          label={t('budget.view')}
          value={tab}
          onselect={(v) => (chosen = v)}
          options={[
            { value: 'spent', label: t('budget.tabSpent') },
            { value: 'plan', label: t('budget.tabPlan') },
          ]}
        />
      {/if}

      {#if tab === 'spent'}
        {#if spent.base === 'spending'}
          <p class="notice muted">{t('budget.noIncomeNote', { month: formatMonth(month) })}</p>
        {/if}

        <figure class="chart">
          <svg viewBox="0 0 {SIZE} {SIZE}" role="img" aria-label={donutLabel}>
            {#each wedges as w, i (i)}
              <path d={w.d} style:fill={w.color} fill-rule="evenodd" class="wedge" />
            {/each}
            {#if centre}
              <text x={SIZE / 2} y="66" class="c-label" text-anchor="middle">{centre.label}</text>
              <text
                x={SIZE / 2}
                y="85"
                class="c-amount"
                class:out={centre.over}
                text-anchor="middle"
              >
                {centre.amount}
              </text>
              <text x={SIZE / 2} y="100" class="c-label" text-anchor="middle">{centre.line}</text>
            {/if}
          </svg>
        </figure>

        <ul class="rows">
          {#each spent.rows as row (row.kind + row.name)}
            <li>
              {#if row.kind === 'group'}
                <button
                  type="button"
                  class="head"
                  aria-expanded={opened === row.name}
                  onclick={() => (opened = opened === row.name ? null : row.name)}
                >
                  <span class="dot" style:background={row.color} aria-hidden="true"></span>
                  <span class="name">{groupLabel(row.name)}</span>
                  <span class="pct muted">{row.percent} %</span>
                  <span class="amount">{formatCents(row.cents)}</span>
                  <Icon name={opened === row.name ? 'chevron-down' : 'chevron-right'} size={16} />
                </button>
                {#if opened === row.name}
                  <ul class="cats">
                    {#each row.categories as c (c.name)}
                      <li>
                        <span>{categoryLabel(c.name)}</span>
                        <span>{formatCents(c.totalCents)}</span>
                      </li>
                    {/each}
                  </ul>
                {/if}
              {:else}
                <div class="head fixed" class:over={row.kind === 'over'}>
                  <span
                    class="dot"
                    class:ring={row.kind === 'over'}
                    style:background={row.kind === 'over' ? 'transparent' : row.color}
                    aria-hidden="true"
                  ></span>
                  <span class="name strong">{rowName(row)}</span>
                  <span class="pct muted">{row.percent} %</span>
                  <span class="amount strong">
                    {row.kind === 'over' ? '−' : ''}{formatCents(row.cents)}
                  </span>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
        <p class="muted small">
          {spent.overCents > 0
            ? t('budget.overNote')
            : spent.base === 'income'
              ? t('budget.shareNote')
              : ''}
        </p>
      {:else if plan === null}
        <section class="empty">
          <h2>{t('budget.noPlanTitle')}</h2>
          <p class="muted">{t('budget.noPlanBody', { month: formatMonth(month) })}</p>
          <p class="muted">{t('budget.noPlanSpent')}</p>
          <button class="btn" type="button" onclick={() => (chosen = 'spent')}>
            {t('budget.seeSpent')}
          </button>
        </section>
      {:else}
        <h2>{t('budget.planTitle')}</h2>
        <p class="muted small">{t('budget.planIntro')}</p>
        <ul class="plan">
          {#each plan as row (row.name)}
            <li>
              <div class="line">
                <span class="who">
                  <span class="dot" style:background={row.color} aria-hidden="true"></span>
                  {groupLabel(row.name)}
                </span>
                <span class:muted={!row.over} class:out={row.over} class:strong={row.over}>
                  {row.spentPercent} %
                </span>
              </div>
              <div
                class="bar"
                role="progressbar"
                aria-label={t('budget.progress', { group: groupLabel(row.name) })}
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={Math.min(row.spentPercent, 100)}
              >
                <div class="fill" class:over={row.over} style:width="{row.fill * 100}%"></div>
              </div>
              <div class="line small muted">
                <span>
                  {t('budget.ofBudget', {
                    spent: formatCents(row.spentCents),
                    budget: formatCents(row.budgetCents),
                    share: row.percent,
                  })}
                </span>
                {#if row.over}
                  <span class="out strong">
                    {t('budget.over', { amount: formatCents(-row.leftCents) })}
                  </span>
                {:else if row.onPlan}
                  <span>{t('budget.onPlan')}</span>
                {:else}
                  <span class="in strong">
                    {t('budget.left', { amount: formatCents(row.leftCents) })}
                  </span>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  {/if}
</main>

<style>
  .totals {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--rule);
  }
  .totals div {
    display: flex;
    flex-direction: column;
  }
  .label {
    font-size: 0.8rem;
  }
  .totals strong {
    font-size: 1.1rem;
  }
  .strong {
    font-weight: 600;
  }
  .small {
    font-size: 0.85rem;
  }
  .notice {
    margin: var(--space-3) 0 0;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--rule);
    border-radius: 0.5rem;
    font-size: 0.9rem;
  }
  .chart {
    display: flex;
    justify-content: center;
    margin: var(--space-4) 0 var(--space-2);
  }
  svg {
    width: 13rem;
    height: 13rem;
    flex: none;
  }
  .wedge {
    stroke: var(--bg);
    stroke-width: 2;
  }
  .c-label {
    font-size: 8px;
    fill: var(--muted);
  }
  .c-amount {
    font-size: 16px;
    font-weight: 600;
    fill: var(--ink);
  }
  .c-amount.out {
    fill: var(--out);
  }
  .rows,
  .cats,
  .plan {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .rows > li {
    border-top: 1px solid var(--rule);
  }
  .rows > li:last-child {
    border-bottom: 1px solid var(--rule);
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 3rem;
    padding: var(--space-2) 0;
    border: 0;
    background: transparent;
    text-align: left;
  }
  .head.fixed {
    padding-right: 1.75rem;
  }
  .head.over {
    color: var(--out);
  }
  .dot {
    width: 0.9rem;
    height: 0.9rem;
    border-radius: 50%;
    flex: none;
  }
  .dot.ring {
    border: 2px solid var(--out);
    box-sizing: border-box;
  }
  .name {
    flex: 1;
    min-width: 0;
  }
  .pct {
    font-size: 0.9rem;
  }
  .amount {
    min-width: 5.5rem;
    text-align: right;
  }
  .cats {
    padding: 0 0 var(--space-2) calc(0.9rem + var(--space-3));
  }
  .cats li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-1) 0;
    font-size: 0.9rem;
    color: var(--muted);
  }
  .plan > li {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--rule);
  }
  .line {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .who {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .bar {
    height: 0.5rem;
    background: var(--rule);
    border-radius: 0.25rem;
    overflow: hidden;
  }
  .fill {
    height: 100%;
    background: var(--accent);
  }
  .fill.over {
    background: var(--out);
  }
  .empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    margin-top: var(--space-5);
  }
  .empty h2,
  h2 {
    margin: var(--space-4) 0 var(--space-1);
  }
</style>
