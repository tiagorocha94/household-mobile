<script lang="ts">
  import { summaryWording } from '../lib/compare-text.ts';
  import { t } from '../lib/i18n/index.ts';
  import type { Snippet } from 'svelte';
  import type { Category } from '../lib/categories.ts';
  import Amount from './Amount.svelte';
  import { displayName } from '../lib/person.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { AddedSummary } from '../lib/recurring-notice.ts';
  import type { Direction } from '../lib/types.ts';
  import type { MonthView } from '../lib/view.ts';
  import CategoryChart from './CategoryChart.svelte';
  import CategoryTotals from './CategoryTotals.svelte';
  import EmptyState from './EmptyState.svelte';
  import AccountBalance from './AccountBalance.svelte';
  import AddButton from './AddButton.svelte';
  import { NOTHING_UNSENT, type UnsentEffect } from '../lib/account-balance.ts';
  import type { BalanceSnapshot } from '../lib/balance-load.ts';
  import Icon from './Icon.svelte';
  import MonthData from './MonthData.svelte';
  import MonthPicker from './MonthPicker.svelte';
  import PendingNotice from './PendingNotice.svelte';
  import type { PendingSummary } from '../lib/pending-notice.ts';
  import RecurringNotice from './RecurringNotice.svelte';
  import CreditDueNotice from './CreditDueNotice.svelte';
  import type { DueCredit } from '../lib/accounts.ts';
  import { loadAccountsCache, refreshAccountsCache } from '../lib/accounts-load.ts';
  import { createReader } from '../lib/sync/client.ts';
  import TypeTabs from './TypeTabs.svelte';

  interface Props {
    storage: Storage;
    /** The connected person's name; null when the phone is not connected. */
    person: string | null;
    month: string;
    tab: Direction;
    hideAmounts: boolean;
    /** True while Hide amounts is on, so the eye that shows them for a moment is offered. */
    canReveal?: boolean;
    /** True while the amounts are shown for a moment; `hideAmounts` is then already false. */
    revealed?: boolean;
    ontogglereveal?: () => void;
    /** Shows less: no comparison, chart or percentages, and only the categories with amounts. */
    simplified?: boolean;
    /** The last account balance read from the server; null until one has been read. */
    account?: BalanceSnapshot | null;
    /** What waits to be sent, which the balance adds. */
    unsent?: UnsentEffect;
    onmonth: (month: string) => void;
    ontab: (tab: Direction) => void;
    onadd: (direction: Direction) => void;
    onmovements: () => void;
    oncategory: (category: string) => void;
    categories: readonly Category[];
    /** What recurring movements just added, or null when there is nothing to tell. */
    added?: AddedSummary | null;
    onviewadded?: () => void;
    ondismissadded?: () => void;
    /** The movements waiting to be confirmed, or null when there are none (or it was dismissed). */
    pending?: PendingSummary | null;
    onreviewpending?: () => void;
    ondismisspending?: () => void;
    /** Opens the Credits page, from the notice about payments not recorded. */
    oncredits?: () => void;
    menu: Snippet;
  }
  // Set by the first tap on the eye, so nothing is announced before the person uses it.
  let announce = $state(false);
  let {
    storage,
    person,
    month,
    tab,
    hideAmounts,
    canReveal = false,
    revealed = false,
    ontogglereveal,
    simplified = false,
    account = null,
    unsent = NOTHING_UNSENT,
    onmonth,
    ontab,
    onadd,
    onmovements,
    oncategory,
    categories,
    added = null,
    onviewadded = () => {},
    ondismissadded = () => {},
    pending = null,
    onreviewpending = () => {},
    ondismisspending = () => {},
    oncredits = () => {},
    menu,
  }: Props = $props();
  // The credits whose payment of this month is not recorded, from the accounts as last read (the
  // Accounts pages and the movement form refresh them). Only a nicety: without them, no notice.
  const reader = createReader();
  let due = $state<DueCredit[]>([]);
  $effect(() => {
    if (person === null) {
      due = [];
      return;
    }
    let stale = false;
    void (async () => {
      const kept = await loadAccountsCache(storage).catch(() => null);
      if (!stale && kept) due = kept.due;
      const fresh = await refreshAccountsCache(storage, reader);
      if (!stale && fresh) due = fresh.due;
    })();
    return () => {
      stale = true;
    };
  });
  // What the month shows, to know when it is empty (and has its own add button).
  let monthView = $state<MonthView | null>(null);
</script>

<main class="screen home">
  <header class="top app-bar">
    {@render menu()}
    <div class="title">
      <h1>{t('home.title')}</h1>
      {#if person}<p class="muted who">{displayName(person)}</p>{/if}
    </div>
    {#if person && !simplified}<AccountBalance snapshot={account} {unsent} {hideAmounts} />{/if}
    <button
      class="btn btn-icon list"
      type="button"
      onclick={onmovements}
      aria-label={t('home.movementsList')}
    >
      <Icon name="list" size={24} />
    </button>
  </header>

  {#if pending}
    <PendingNotice summary={pending} onreview={onreviewpending} ondismiss={ondismisspending} />
  {/if}

  {#if due.length > 0}
    <CreditDueNotice {due} onview={oncredits} />
  {/if}

  {#if added}
    <RecurringNotice summary={added} onview={onviewadded} ondismiss={ondismissadded} />
  {/if}

  <!-- Tells a screen reader what the eye did: the amounts change somewhere else on the page. -->
  <p class="sr-only" role="status">
    {announce && canReveal
      ? revealed
        ? t('privacy.amountsShown')
        : t('privacy.amountsHidden')
      : ''}
  </p>
  <MonthPicker {month} {storage} onchange={onmonth}>
    {#if canReveal}
      <button
        class="btn btn-icon eye"
        class:on={revealed}
        type="button"
        onclick={() => {
          announce = true;
          ontogglereveal?.();
        }}
        aria-label={revealed ? t('privacy.hideAgain') : t('privacy.showAmounts')}
        data-testid="reveal-amounts"
      >
        <Icon name={revealed ? 'eye-off' : 'eye'} size={22} />
      </button>
    {/if}
  </MonthPicker>
  <MonthData {storage} {month} {categories} onview={(view) => (monthView = view)}>
    {#snippet children(view, comparison)}
      {@const summary = comparison
        ? summaryWording(
            comparison.expense,
            comparison.income,
            comparison.basis,
            comparison.previous,
            hideAmounts,
          )
        : null}
      {@const balance = view.totals.income - view.totals.expense}
      <p class="balance" class:tight={summary && !simplified} data-testid="month-balance">
        <span class="muted">{t('home.balance')}</span>
        <strong class={!hideAmounts ? (balance > 0 ? 'in' : balance < 0 ? 'out' : '') : ''}>
          <Amount
            cents={Math.abs(balance)}
            hide={hideAmounts}
            sign={balance > 0 ? '+' : balance < 0 ? '−' : ''}
          />
        </strong>
      </p>
      {#if summary && !simplified}
        <div class="compare" data-testid="month-compare">
          <p class="basis muted">{summary.basis}</p>
          <div class="parts">
            {#each summary.parts as part (part.label)}
              <div>
                <div class="muted label">{part.label}</div>
                <div
                  class="change"
                  class:in={part.wording.tone === 'better'}
                  class:out={part.wording.tone === 'worse'}
                  class:muted={part.wording.tone === 'flat'}
                >
                  {part.wording.text}
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
      <TypeTabs {tab} {ontab} />

      <div role="tabpanel" aria-label={t(tab === 'expense' ? 'tabs.expenses' : 'tabs.incomes')}>
        {#if view[tab].rows.length === 0}
          <EmptyState
            title={t(tab === 'expense' ? 'home.noExpenses' : 'home.noIncomes')}
            text={t(tab === 'expense' ? 'home.noExpensesText' : 'home.noIncomesText')}
            actionLabel={t(tab === 'expense' ? 'home.addExpense' : 'home.addIncome')}
            onaction={() => onadd(tab)}
          />
        {:else if !simplified}
          <CategoryChart
            slices={view[tab].slices}
            totalCents={view[tab].totalCents}
            direction={tab}
            {hideAmounts}
          />
        {/if}
        <CategoryTotals
          rows={view[tab].totals}
          direction={tab}
          {hideAmounts}
          {simplified}
          comparison={simplified ? null : comparison}
          onselect={oncategory}
        />
      </div>
    {/snippet}
  </MonthData>

  <!-- An empty month has its own button; the floating one is for when there is something to look at. -->
  {#if !(monthView && monthView[tab].rows.length === 0)}
    <AddButton direction={tab} {onadd} />
  {/if}
</main>

<style>
  /* While the amounts are shown for a moment the eye is filled, so it is clear they are showing. */
  .eye.on {
    background: var(--accent);
    color: var(--bg);
  }
  .title {
    flex: 1;
    min-width: 0;
  }
  /* Room under the content for the floating add button. */
  .home {
    padding-bottom: calc(5.5rem + env(safe-area-inset-bottom));
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .top h1 {
    margin: 0;
    font-size: 1.6rem;
  }
  .who {
    margin: 0;
    font-size: 0.85rem;
  }
  .compare {
    margin: 0 0 var(--space-3);
  }
  .basis {
    margin: 0 0 var(--space-1);
    font-size: 0.75rem;
  }
  .parts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }
  .label {
    font-size: 0.75rem;
  }
  .change {
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
  }
  .balance {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin: 0 0 var(--space-3);
  }
  .balance.tight {
    margin-bottom: 0;
  }
  .balance strong {
    font-size: 1.4rem;
    font-variant-numeric: tabular-nums;
  }
</style>
