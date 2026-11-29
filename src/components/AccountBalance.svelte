<script lang="ts">
  import { balanceAge, NOTHING_UNSENT, type UnsentEffect } from '../lib/account-balance.ts';
  import type { BalanceSnapshot } from '../lib/balance-load.ts';
  import { t } from '../lib/i18n/index.ts';
  import Amount from './Amount.svelte';

  interface Props {
    /** The last balance read from the server; null when none has been read yet. */
    snapshot: BalanceSnapshot | null;
    /** What waits to be sent: new movements are added to the figure. */
    unsent?: UnsentEffect;
    hideAmounts: boolean;
  }
  let { snapshot, unsent = NOTHING_UNSENT, hideAmounts }: Props = $props();

  // One note under the label, the most important first: what the figure does not include, what it
  // does include that is not sent yet, and how old it is (nothing when it was read today).
  const age = $derived(snapshot ? balanceAge(snapshot.readAt, new Date()) : null);
  const note = $derived(
    unsent.differs
      ? t('balance.mayDiffer')
      : unsent.unsent > 0
        ? t('balance.unsent', { n: String(unsent.unsent) })
        : age === null || age.kind === 'today'
          ? ''
          : age.kind === 'yesterday'
            ? t('balance.yesterday')
            : t('balance.daysAgo', { days: String(age.days) }),
  );
  const stale = $derived(note !== '');
  const cents = $derived(
    snapshot && snapshot.balanceCents !== null ? snapshot.balanceCents + unsent.netCents : null,
  );
</script>

<div class="account" data-testid="account-balance">
  <span class="label muted">{t('balance.label')}{note ? ` · ${note}` : ''}</span>
  {#if cents === null}
    <strong class="amount muted"
      ><span aria-hidden="true">—</span><span class="sr-only">{t('balance.none')}</span></strong
    >
  {:else}
    <strong class="amount" class:out={!hideAmounts && cents < 0}>
      {#if stale}<span class="dot" aria-hidden="true"></span>{/if}<Amount
        {cents}
        hide={hideAmounts}
      />
    </strong>
  {/if}
</div>

<style>
  .account {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    margin-right: var(--space-3);
    text-align: right;
  }
  .label {
    font-size: 0.7rem;
    white-space: nowrap;
  }
  .amount {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font-size: 1rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .dot {
    width: 0.45rem;
    height: 0.45rem;
    border-radius: 50%;
    background: var(--balance);
  }
</style>
