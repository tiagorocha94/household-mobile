<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import type { AccountsSnapshot } from '../lib/accounts.ts';
  import { loadAccountsCache, readAccounts, saveAccountsCache } from '../lib/accounts-load.ts';
  import {
    dueMonthOf,
    groupByOwnership,
    POLICY_KIND_LABELS,
    policyGroups,
    realCostOf,
    returnPctOf,
    summaryOf,
    totalsOf,
    valueMonthOf,
    type AccountGroup,
  } from '../lib/accounts-view.ts';
  import { currentMonth, formatMonth } from '../lib/date.ts';
  import { readStamp } from '../lib/goals-text.ts';
  import { t } from '../lib/i18n/index.ts';
  import { formatCents, formatWholeEuros } from '../lib/money.ts';
  import { menuIcon } from '../lib/navigation.ts';
  import type { Storage } from '../lib/storage/types.ts';
  import { createReader } from '../lib/sync/client.ts';
  import { loadUnsent } from '../lib/unsent-load.ts';
  import { overlayAccounts, type Unsent } from '../lib/unsent-overlay.ts';
  import { createServerRead, failureMessage, type ReadFailure } from '../lib/server-read.ts';
  import Icon from './Icon.svelte';
  import EmptyState from './EmptyState.svelte';
  import ReadFreshness from './ReadFreshness.svelte';
  import ReadStatus from './ReadStatus.svelte';
  import UnsentNote from './UnsentNote.svelte';
  import ScreenHeader from './ScreenHeader.svelte';

  interface Props {
    storage: Storage;
    /** Which page: the savings accounts, the investment accounts, the credits or the insurance. */
    kind: 'savings' | 'investments' | 'credits' | 'insurance';
    /** The person this phone belongs to; says which accounts are theirs. */
    person: string | null;
    onback: () => void;
    menu: Snippet;
  }
  let { storage, kind, person, onback, menu }: Props = $props();

  const reader = createReader();

  let snapshot = $state<AccountsSnapshot | null>(null);
  let unsent = $state<Unsent[]>([]);
  let loading = $state(true);
  let failure = $state<ReadFailure | null>(null);

  const read = createServerRead<AccountsSnapshot>({
    storage: () => storage,
    read: (config) => readAccounts(reader, config),
    keep: async (answer) => {
      snapshot = answer;
      await saveAccountsCache(storage, answer);
      unsent = await loadUnsent(storage);
    },
    onchange: (state) => {
      loading = state.loading;
      failure = state.failure;
    },
  });
  const refresh = read.refresh;

  onMount(() => {
    void (async () => {
      const [cached, waiting] = await Promise.all([
        loadAccountsCache(storage),
        loadUnsent(storage),
      ]);
      snapshot = cached;
      unsent = waiting;
      await refresh();
    })();
  });

  // What the server said, with the new movements not sent yet added (and the note that says so).
  const overlaid = $derived(snapshot ? overlayAccounts(snapshot, unsent, currentMonth()) : null);
  const shown = $derived(overlaid?.snapshot ?? null);
  const totals = $derived(shown ? totalsOf(shown) : null);
  const stamp = $derived(snapshot ? readStamp(snapshot.readAt, new Date()) : null);
  const TITLES = {
    savings: 'menu.savings',
    investments: 'menu.investments',
    credits: 'menu.credits',
    insurance: 'menu.insurance',
  } as const;
  const TOTAL_LABELS = {
    savings: 'accounts.totalSavings',
    investments: 'accounts.totalInvestments',
    credits: 'accounts.stillToPay',
    insurance: 'accounts.totalInsurance',
  } as const;
  const title = $derived(t(TITLES[kind]));

  const failureText = (f: ReadFailure) =>
    failureMessage(f, {
      notConnected: t('accounts.notConnected'),
      unauthorized: t('accounts.unauthorized'),
      offline: t('accounts.offline'),
      failed: t('accounts.failed'),
    });

  function groupTitle(group: AccountGroup<unknown>): string {
    if (group.ownership === 'yours') return t('accounts.mine');
    if (group.ownership === 'household') return t('accounts.household');
    return t('accounts.ownersGroup', { name: group.owner ?? '' });
  }

  /** `+14,0 %`, `-3,0 %`, or a dash when nothing was added. */
  function returnText(pct: number | null): string {
    if (pct === null) return '—';
    const text = pct.toLocaleString('pt-PT', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
      signDisplay: 'exceptZero',
    });
    return `${text} %`;
  }

  const returnClass = (pct: number | null) => (pct === null ? '' : pct < 0 ? 'loss' : 'gain');

  function valueText(month: string | null): string {
    return month ? t('accounts.valueIn', { month: formatMonth(month) }) : t('accounts.noValue');
  }
</script>

<main class="screen">
  <ScreenHeader {title} {onback} {menu} />

  {#if snapshot === null}
    <ReadStatus
      {loading}
      loadingText={t('accounts.loading')}
      failure={failure ? failureText(failure) : ''}
      canRetry={failure !== 'not-connected'}
      onretry={refresh}
    />
  {:else if totals && shown}
    <section class="hero" aria-labelledby="total-title">
      <p id="total-title" class="muted label">
        {t(TOTAL_LABELS[kind])}
      </p>
      <p class="big">
        {formatCents(
          kind === 'savings'
            ? totals.savingsCents
            : kind === 'investments'
              ? totals.investmentsCents
              : kind === 'credits'
                ? totals.creditsCents
                : totals.insuranceCents,
        )}
      </p>
      <ReadFreshness
        {stamp}
        {loading}
        failure={failure ? failureText(failure) : null}
        onrefresh={refresh}
      />
      <UnsentNote count={overlaid?.counts[kind] ?? 0} />
    </section>

    {#if kind === 'savings'}
      {#if shown.savings.length === 0}<EmptyState
          icon={menuIcon('savings')}
          title={t('accounts.none')}
        />{/if}
      {#each groupByOwnership(shown.savings, person) as group (group.key)}
        {@const balance = group.items.reduce((sum, a) => sum + a.balanceCents, 0)}
        <details class="group" open={group.ownership !== 'other'}>
          <summary>
            <span class="group-head">
              <strong>{groupTitle(group)}</strong>
              <span class="chev" aria-hidden="true"></span>
            </span>
            <span class="stats one">
              <span class="stat">
                <span class="muted">{t('accounts.balance')}</span>
                <strong>{formatCents(balance)}</strong>
              </span>
            </span>
          </summary>
          <ul class="cards">
            {#each group.items as account (account.id)}
              <li>
                <div class="line">
                  <strong>{account.name}</strong>
                  <strong>{formatCents(account.balanceCents)}</strong>
                </div>
                <p class="muted sub">
                  {valueText(account.lastSnapshotMonth)}
                  {#if account.targetCents !== null}
                    · {t('accounts.targetOf', {
                      target: formatWholeEuros(account.targetCents),
                      pct: account.progressPct,
                    })}
                  {/if}
                </p>
                {#if account.targetCents !== null}
                  <div
                    class="bar"
                    role="progressbar"
                    aria-label={account.name}
                    aria-valuenow={account.progressPct}
                    aria-valuemin="0"
                    aria-valuemax="100"
                  >
                    <div class="fill" style:width="{Math.min(account.progressPct, 100)}%"></div>
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        </details>
      {/each}
    {:else if kind === 'investments'}
      {#if shown.investments.length === 0}<EmptyState
          icon={menuIcon('investments')}
          title={t('accounts.none')}
        />{/if}
      {#each groupByOwnership(shown.investments, person) as group (group.key)}
        {@const sum = summaryOf(group.items)}
        <details class="group" open={group.ownership !== 'other'}>
          <summary>
            <span class="group-head">
              <strong>{groupTitle(group)}</strong>
              <span class="chev" aria-hidden="true"></span>
            </span>
            <span class="stats">
              <span class="stat">
                <span class="muted">{t('accounts.addedShort')}</span>
                <strong>{formatCents(sum.addedCents)}</strong>
              </span>
              <span class="stat">
                <span class="muted">{t('accounts.valueShort')}</span>
                <strong>{formatCents(sum.valueCents)}</strong>
              </span>
              <span class="stat">
                <span class="muted">{t('accounts.returnShort')}</span>
                <strong class={returnClass(sum.returnPct)}>{returnText(sum.returnPct)}</strong>
              </span>
            </span>
          </summary>
          <ul class="cards">
            {#each group.items as account (account.id)}
              <li>
                <div class="line">
                  <strong>{account.name}</strong>
                  <span class="muted sub-inline">{valueText(valueMonthOf(account))}</span>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t('accounts.instrument')}</th>
                      <th scope="col">{t('accounts.addedShort')}</th>
                      <th scope="col">{t('accounts.valueShort')}</th>
                      <th scope="col">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {#each account.instruments as instrument (instrument.id)}
                      {@const pct = returnPctOf(
                        instrument.allocatedCents,
                        instrument.currentValueCents,
                      )}
                      <tr>
                        <th scope="row">{instrument.name}</th>
                        <td>{formatCents(instrument.allocatedCents)}</td>
                        <td><strong>{formatCents(instrument.currentValueCents)}</strong></td>
                        <td class={returnClass(pct)}>{returnText(pct)}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </li>
            {/each}
          </ul>
        </details>
      {/each}
    {:else if kind === 'insurance'}
      {#if shown.insurance.length === 0}<EmptyState
          icon={menuIcon('insurance')}
          title={t('accounts.none')}
        />{/if}
      {@const groups = policyGroups(shown.insurance)}
      {#each [{ key: 'active', title: t('accounts.active'), items: groups.active }, { key: 'ended', title: t('accounts.ended'), items: groups.ended }] as section (section.key)}
        {#if section.items.length > 0}
          <section class="policies" aria-label={section.title}>
            <h2 class="muted label">{section.title}</h2>
            <ul class="cards">
              {#each section.items as policy (policy.id)}
                <li>
                  <div class="line">
                    <strong>{policy.name}</strong>
                    <strong>{formatCents(policy.totalPaidCents)}</strong>
                  </div>
                  <p class="muted sub">
                    {t(POLICY_KIND_LABELS[policy.kind])} · {policy.insurer}
                    {#if policy.credit !== null}
                      · {t('accounts.forCredit', { credit: policy.credit })}
                    {/if}
                  </p>
                  <p class="muted sub">
                    {policy.lastPaymentMonth
                      ? t('accounts.lastPaid', { month: formatMonth(policy.lastPaymentMonth) })
                      : t('accounts.noPaymentYet')}
                    {#if policy.status === 'ended' && policy.endMonth !== null}
                      · {t('accounts.endedIn', { month: formatMonth(policy.endMonth) })}
                    {/if}
                  </p>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
      {/each}
    {:else}
      {#if shown.credits.length === 0}<EmptyState
          icon={menuIcon('credits')}
          title={t('accounts.none')}
        />{/if}
      <ul class="cards">
        {#each shown.credits as credit (credit.id)}
          {@const dueMonth = dueMonthOf(credit, shown)}
          {@const cost = realCostOf(credit, shown.insurance)}
          <li>
            <div class="line">
              <strong>{credit.name}</strong>
              <strong>{formatCents(credit.outstandingPrincipalCents)}</strong>
            </div>
            <p class="muted sub">
              {#if credit.status === 'paid_off'}
                {t('accounts.paidOff')}
              {:else}
                {t('accounts.paid', { pct: credit.progressPct })}
                {#if credit.expectedDay !== null}
                  · {t('accounts.dueDay', { day: credit.expectedDay })}
                {/if}
                {#if dueMonth === null && credit.lastPaymentMonth === currentMonth()}
                  · {t('accounts.recorded', { month: formatMonth(currentMonth()) })}
                {/if}
              {/if}
            </p>
            {#if cost !== null}
              <p class="muted sub" data-testid="real-cost">
                {t('accounts.realCost', {
                  total: formatCents(cost.totalCents),
                  insurance: formatCents(cost.insuranceCents),
                })}
              </p>
            {/if}
            {#if dueMonth !== null}
              <p class="tag">{t('accounts.notRecorded', { month: formatMonth(dueMonth) })}</p>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</main>

<style>
  .hero {
    margin-top: var(--space-3);
  }
  .policies {
    margin-top: var(--space-4);
  }
  .policies h2 {
    font-weight: 400;
  }
  .policies .cards {
    margin-top: var(--space-1);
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
  .cards {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .cards {
    margin-top: var(--space-4);
  }
  .cards > li {
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--rule);
  }
  .line {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
  }
  .sub {
    margin: var(--space-1) 0 0;
    font-size: 0.8rem;
  }
  .bar {
    height: 0.5rem;
    margin-top: var(--space-2);
    border-radius: 999px;
    background: var(--rule);
  }
  .fill {
    height: 100%;
    border-radius: 999px;
    background: var(--accent);
  }
  .group {
    margin-top: var(--space-4);
    border: 1px solid var(--rule);
    border-radius: 0.8rem;
  }
  .group > summary {
    display: block;
    padding: var(--space-3);
    cursor: pointer;
    list-style: none;
  }
  .group > summary::-webkit-details-marker {
    display: none;
  }
  .group-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .chev {
    width: 0.5rem;
    height: 0.5rem;
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: rotate(45deg);
  }
  .group[open] .chev {
    transform: rotate(-135deg);
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
  .stats.one {
    grid-template-columns: minmax(0, 1fr);
  }
  .stat {
    display: flex;
    flex-direction: column;
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
  }
  .stat .muted {
    font-size: 0.75rem;
  }
  .group .cards {
    margin: 0;
    padding: 0 var(--space-3);
    border-top: 1px solid var(--rule);
  }
  .group .cards > li:last-child {
    border-bottom: 0;
  }
  .sub-inline {
    font-size: 0.8rem;
  }
  table {
    width: 100%;
    margin-top: var(--space-2);
    border-collapse: collapse;
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: var(--space-1) 0;
    text-align: right;
    font-weight: 400;
  }
  th:first-child {
    text-align: left;
  }
  thead th {
    font-size: 0.75rem;
    color: var(--muted);
  }
  .gain {
    color: var(--in);
  }
  .loss {
    color: var(--out);
  }
  .tag {
    display: inline-block;
    margin: var(--space-1) 0 0;
    padding: 0 var(--space-2);
    border: 1px solid var(--out);
    border-radius: 999px;
    color: var(--out);
    font-size: 0.8rem;
  }
</style>
