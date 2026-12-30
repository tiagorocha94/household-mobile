<script lang="ts">
  import { categoryLook, type Category } from '../lib/categories.ts';
  import { iconColorOn } from '../lib/color.ts';
  import { formatDay, monthOf } from '../lib/date.ts';
  import { errorMessage } from '../lib/errors.ts';
  import { centsToInput, validateForm, type FormErrors } from '../lib/form.ts';
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { Pending } from '../lib/types.ts';
  import Icon from './Icon.svelte';
  import AmountField from './AmountField.svelte';
  import ConfirmAction from './ConfirmAction.svelte';
  import DateField from './DateField.svelte';
  import NoteField from './NoteField.svelte';
  import ScreenHeader from './ScreenHeader.svelte';

  interface Props {
    storage: Storage;
    id: number;
    /** All categories with this phone's choices applied. */
    categories: readonly Category[];
    /** Called after confirming (with the month of the new movement) or skipping (null). */
    ondone: (month: string | null) => void;
    onback: () => void;
  }
  let { storage, id, categories, ondone, onback }: Props = $props();

  type Phase = 'loading' | 'ready' | 'missing' | 'error';
  let phase = $state<Phase>('loading');
  let loadError = $state('');
  let pending = $state<Pending | null>(null);
  let amount = $state('');
  let date = $state('');
  let note = $state('');
  let notes = $state<string[]>([]);
  let errors = $state<FormErrors>({});
  let failure = $state('');
  let busy = $state(false);
  let confirmSkip = $state(false);

  $effect(() => {
    let stale = false;
    storage.listPending().then(
      (all) => {
        if (stale) return;
        const found = all.find((p) => p.id === id);
        if (!found) {
          phase = 'missing';
          return;
        }
        pending = found;
        amount = found.amountCents === null ? '' : centsToInput(found.amountCents);
        date = found.dueDate;
        note = found.note ?? '';
        phase = 'ready';
        storage.listNotes(found.category).then(
          (n) => {
            if (!stale) notes = n;
          },
          () => {},
        );
      },
      (e: unknown) => {
        if (stale) return;
        loadError = errorMessage(e);
        phase = 'error';
      },
    );
    return () => {
      stale = true;
    };
  });

  const category = $derived(pending ? categoryLook(pending.category, categories) : null);

  async function confirm(event: SubmitEvent) {
    event.preventDefault();
    if (!pending || !category) return;
    failure = '';
    const result = validateForm(
      { direction: category.direction, category: category.name, amount, date, note, tags: [] },
      [category],
    );
    if (!result.ok) {
      errors = result.errors;
      return;
    }
    errors = {};
    busy = true;
    try {
      await storage.confirmPending(id, result.value);
      ondone(monthOf(result.value.date));
    } catch (e) {
      failure = errorMessage(e);
      busy = false;
    }
  }

  async function skip() {
    busy = true;
    failure = '';
    try {
      await storage.skipPending(id);
      ondone(null);
    } catch (e) {
      failure = errorMessage(e);
      busy = false;
      confirmSkip = false;
    }
  }
</script>

<main class="screen">
  <ScreenHeader title={t('pending.confirmTitle')} {onback} />

  {#if phase === 'loading'}
    <p class="muted">{t('common.loading')}</p>
  {:else if phase === 'missing'}
    <p class="error" role="alert">{t('pending.missing')}</p>
  {:else if phase === 'error'}
    <p class="error" role="alert">{t('pending.loadError', { message: loadError })}</p>
  {:else if pending && category}
    <p class="info muted">
      <Icon name="repeat" size={18} color="var(--accent)" />
      <span
        >{t('pending.from', {
          category: categoryLabel(category.name),
          date: formatDay(pending.dueDate),
        })}</span
      >
    </p>
    <form onsubmit={confirm} novalidate>
      <p class="label">{t('form.category')}</p>
      <p class="fixed">
        <span class="badge" style:background={category.color}>
          <Icon name={category.icon} size={20} color={iconColorOn(category.color)} />
        </span>
        {categoryLabel(category.name)}
      </p>

      <AmountField
        label={t('form.amount')}
        bind:value={amount}
        error={errors.amount}
        oninput={() => (errors.amount = undefined)}
        autofocus
      />

      <DateField
        label={t('form.date')}
        bind:value={date}
        error={errors.date}
        oninput={() => (errors.date = undefined)}
      />
      <p class="muted help">{t('pending.dateHelp')}</p>

      <NoteField bind:value={note} {notes} />

      {#if failure}<p class="error" role="alert">{failure}</p>{/if}

      <div class="actions">
        <button class="btn btn-primary" type="submit" disabled={busy}>{t('pending.add')}</button>
        <button class="btn" type="button" onclick={onback} disabled={busy}
          >{t('common.cancel')}</button
        >
      </div>

      <ConfirmAction
        bind:confirming={confirmSkip}
        help={t('pending.skipHelp')}
        label={t('pending.skip')}
        question={t('pending.confirmSkip')}
        confirmLabel={t('pending.yesSkip')}
        onconfirm={skip}
        {busy}
      />
    </form>
  {/if}
</main>

<style>
  .info {
    display: flex;
    gap: var(--space-2);
    align-items: flex-start;
    margin: 0 0 var(--space-2);
    font-size: 0.85rem;
  }
  .fixed {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    font-weight: 600;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    flex: none;
  }
  .help {
    margin: var(--space-1) 0 0;
    font-size: 0.85rem;
  }
  .actions {
    display: flex;
    gap: var(--space-3);
    margin-top: var(--space-5);
  }
</style>
