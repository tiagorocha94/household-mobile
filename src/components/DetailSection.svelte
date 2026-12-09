<script lang="ts">
  import {
    choiceOf,
    payableCredits,
    payablePolicies,
    usableAccounts,
    type AccountsSnapshot,
    type Instrument,
  } from '../lib/accounts.ts';
  import {
    assignedCents,
    type DetailErrors,
    type DetailFields,
    type DetailKind,
  } from '../lib/detail-form.ts';
  import { centsToInput } from '../lib/form.ts';
  import { t } from '../lib/i18n/index.ts';
  import { formatCents, parseEuros } from '../lib/money.ts';
  import Switch from './Switch.svelte';

  interface Props {
    kind: DetailKind;
    snapshot: AccountsSnapshot;
    person: string;
    /** The expense's amount as typed above; null while it is not an amount. */
    amountCents: number | null;
    amountText: string;
    fields: DetailFields;
    errors: DetailErrors;
    /** What is typed leaves the detail unfinished. */
    missing?: boolean;
    /**
     * Whether the values now are asked. A recurring movement cannot know them beforehand.
     */
    withValues?: boolean;
  }
  let {
    kind,
    snapshot,
    person,
    amountCents,
    amountText,
    fields = $bindable(),
    errors,
    missing = false,
    withValues = true,
  }: Props = $props();

  const accounts = $derived<readonly { id: number; name: string }[]>(
    kind === 'savings'
      ? usableAccounts(snapshot.savings, person)
      : kind === 'goals'
        ? usableAccounts(snapshot.goals, person)
        : kind === 'investments'
          ? usableAccounts(snapshot.investments, person)
          : kind === 'insurance'
            ? payablePolicies(snapshot.insurance)
            : payableCredits(snapshot.credits),
  );
  const choice = $derived(choiceOf(accounts));
  const instruments = $derived<readonly Instrument[]>(
    kind === 'investments'
      ? (snapshot.investments.find((a) => a.id === fields.accountId)?.instruments ?? [])
      : [],
  );

  // A single option is chosen for the person.
  $effect(() => {
    if (choice.only && fields.accountId !== choice.only.id) pick(choice.only.id);
  });

  // An account with one instrument: its amount is the expense's, until another is typed.
  $effect(() => {
    if (kind === 'investments' && fields.follow && instruments.length === 1) {
      const id = instruments[0].id;
      const current = fields.lines[id] ?? { amount: '', value: '' };
      if (current.amount !== amountText) fields.lines[id] = { ...current, amount: amountText };
    }
  });

  function pick(id: number | null) {
    if (id === fields.accountId) return;
    fields.accountId = id;
    fields.lines = {};
    const account = snapshot.investments.find((a) => a.id === id);
    fields.follow = kind === 'investments' && account?.instruments.length === 1;
  }

  function line(id: number) {
    return fields.lines[id] ?? { amount: '', value: '' };
  }
  function setLine(id: number, part: 'amount' | 'value', text: string) {
    fields.lines[id] = { ...line(id), [part]: text };
    if (part === 'amount') fields.follow = false;
  }

  const assigned = $derived(assignedCents(fields, instruments));
  const left = $derived(amountCents === null ? null : amountCents - assigned);
  const accountLabel = $derived(
    t(
      kind === 'savings'
        ? 'detail.savingsAccount'
        : kind === 'goals'
          ? 'detail.goalAccount'
          : kind === 'investments'
            ? 'detail.investmentAccount'
            : kind === 'insurance'
              ? 'detail.policy'
              : 'detail.credit',
    ),
  );

  function putRest(id: number) {
    if (left === null || left <= 0) return;
    const current = parseEuros(line(id).amount);
    const base = current.ok ? current.cents : 0;
    setLine(id, 'amount', centsToInput(base + left));
  }
</script>

<section class="detail" aria-labelledby="detail-title" data-testid="detail-section">
  <h2 id="detail-title">{t('detail.title')}</h2>
  {#if missing}
    <p class="missing" data-testid="detail-missing">{t('detail.missingTag')}</p>
  {/if}
  <p class="muted help">{t('detail.help')}</p>

  {#if accounts.length === 0}
    <p class="muted">{t('detail.noAccounts')}</p>
  {:else}
    <label for="detail-account">{accountLabel}</label>
    <select
      id="detail-account"
      value={fields.accountId === null ? '' : String(fields.accountId)}
      disabled={choice.locked}
      onchange={(e) => pick(e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
    >
      {#if !choice.locked}<option value="">{t('detail.choose')}</option>{/if}
      {#each accounts as account (account.id)}
        <option value={String(account.id)}>{account.name}</option>
      {/each}
    </select>
    {#if choice.locked}<p class="muted help">{t('detail.onlyOne')}</p>{/if}

    {#if kind === 'savings' && withValues && fields.accountId !== null}
      <label for="detail-value">{t('detail.balanceNow')}</label>
      <input
        id="detail-value"
        bind:value={fields.value}
        inputmode="decimal"
        autocomplete="off"
        placeholder="0,00"
        aria-invalid={errors.value ? 'true' : undefined}
      />
      {#if errors.value}<p class="error" role="alert">{errors.value}</p>{/if}
    {/if}

    {#if kind === 'investments' && fields.accountId !== null}
      {#if instruments.length === 0}
        <p class="muted">{t('detail.noInstruments')}</p>
      {/if}
      {#each instruments as instrument (instrument.id)}
        {@const typed = line(instrument.id)}
        {@const lineErrors = errors.lines?.[instrument.id]}
        <div class="line">
          <strong class="name">{instrument.name}</strong>
          <div class="pair">
            <div class="field">
              <label for="detail-amount-{instrument.id}">
                {t('detail.addedNow')}<span class="sr-only"> · {instrument.name}</span>
              </label>
              <input
                id="detail-amount-{instrument.id}"
                value={typed.amount}
                oninput={(e) => setLine(instrument.id, 'amount', e.currentTarget.value)}
                inputmode="decimal"
                autocomplete="off"
                placeholder="0,00"
                aria-invalid={lineErrors?.amount ? 'true' : undefined}
              />
            </div>
            {#if withValues}
              <div class="field">
                <label for="detail-value-{instrument.id}">
                  {t('detail.valueNowShort')}<span class="sr-only"> · {instrument.name}</span>
                </label>
                <input
                  id="detail-value-{instrument.id}"
                  value={typed.value}
                  disabled={typed.amount.trim() === ''}
                  oninput={(e) => setLine(instrument.id, 'value', e.currentTarget.value)}
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="0,00"
                  aria-invalid={lineErrors?.value ? 'true' : undefined}
                />
              </div>
            {/if}
          </div>
          {#if lineErrors?.amount}<p class="error" role="alert">{lineErrors.amount}</p>{/if}
          {#if lineErrors?.value}<p class="error" role="alert">{lineErrors.value}</p>{/if}
          <p class="muted current">
            {t('detail.currently', {
              added: formatCents(instrument.allocatedCents),
              value: formatCents(instrument.currentValueCents),
            })}
          </p>
          {#if instruments.length > 1 && left !== null && left > 0}
            <button type="button" class="link" onclick={() => putRest(instrument.id)}>
              {t('detail.putRest', { name: instrument.name })}
            </button>
          {/if}
        </div>
      {/each}
      {#if instruments.length > 0 && amountCents !== null}
        <p class="tally muted" data-testid="detail-tally">
          {t('detail.assigned', {
            assigned: formatCents(assigned),
            total: formatCents(amountCents),
          })}
        </p>
      {/if}
      {#if errors.total}<p class="error" role="alert">{errors.total}</p>{/if}
    {/if}

    {#if kind === 'credit' && fields.accountId !== null}
      <label for="detail-principal">{t('detail.principal')}</label>
      <input
        id="detail-principal"
        bind:value={fields.principal}
        inputmode="decimal"
        autocomplete="off"
        placeholder="0,00"
        aria-invalid={errors.principal ? 'true' : undefined}
      />
      {#if errors.principal}<p class="error" role="alert">{errors.principal}</p>{/if}
      <label for="detail-interest">{t('detail.interest')}</label>
      <input
        id="detail-interest"
        bind:value={fields.interest}
        inputmode="decimal"
        autocomplete="off"
        placeholder="0,00"
        aria-invalid={errors.interest ? 'true' : undefined}
      />
      {#if errors.interest}<p class="error" role="alert">{errors.interest}</p>{/if}
      <Switch
        id="detail-extraordinary"
        bind:checked={fields.extraordinary}
        label={t('detail.extraordinary')}
      />
      {#if errors.total}<p class="error" role="alert">{errors.total}</p>{/if}
    {/if}
  {/if}
</section>

<style>
  .detail {
    margin-top: var(--space-5);
    padding: var(--space-3);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
  }
  h2 {
    margin: 0;
    font-size: 1rem;
  }
  .missing {
    margin: var(--space-1) 0 0;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--balance);
  }
  .help {
    margin: var(--space-1) 0 0;
    font-size: 0.85rem;
  }
  select {
    width: 100%;
    min-height: 2.75rem;
    padding: var(--space-2) var(--space-3);
    font: inherit;
    color: var(--ink);
    background: transparent;
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
  }
  .line {
    margin-top: var(--space-3);
    padding: var(--space-3);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
  }
  .name {
    display: block;
    margin-bottom: var(--space-2);
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }
  .field {
    min-width: 0;
  }
  .field label {
    display: block;
    font-size: 0.8rem;
  }
  .field input:disabled {
    opacity: 0.55;
  }
  .current {
    margin: var(--space-2) 0 0;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }
  .tally {
    margin: var(--space-3) 0 0;
    font-variant-numeric: tabular-nums;
  }
  .link {
    min-height: 2.75rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--accent);
    font-weight: 600;
    text-decoration: underline;
  }
</style>
