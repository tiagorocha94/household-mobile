<script lang="ts">
  import { errorMessage } from '../lib/errors.ts';
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { untrack } from 'svelte';
  import type { Category } from '../lib/categories.ts';
  import { formatDayLong, isDay, monthOf, today } from '../lib/date.ts';
  import { findDuplicate } from '../lib/duplicate.ts';
  import { balanceAfter, type BalanceMovement } from '../lib/account-balance.ts';
  import { formatCents, parseEuros } from '../lib/money.ts';
  import { createDetailState } from '../lib/detail-state.svelte.ts';
  import { detailState } from '../lib/movement-detail.ts';
  import { scheduleText } from '../lib/recurring-text.ts';
  import {
    initialFields,
    selectableCategories,
    validateForm,
    withDirection,
    type FormErrors,
    type FormFields,
  } from '../lib/form.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { Direction, Movement } from '../lib/types.ts';
  import CategoryPicker from './CategoryPicker.svelte';
  import DetailSection from './DetailSection.svelte';
  import AmountField from './AmountField.svelte';
  import ConfirmAction from './ConfirmAction.svelte';
  import DateField from './DateField.svelte';
  import NoteField from './NoteField.svelte';
  import TagsField from './TagsField.svelte';
  import { addTag, MAX_TAG_LENGTH, MAX_TAGS, type AddTagProblem } from '../lib/tags.ts';
  import Icon from './Icon.svelte';
  import Tabs from './Tabs.svelte';
  import ScreenHeader from './ScreenHeader.svelte';

  interface Props {
    storage: Storage;
    /** The movement to edit, or null to add one. */
    id: number | null;
    /** The tab the person came from; the starting type when adding. */
    direction: Direction;
    /** Called after a save or delete with the month and type to show. */
    ondone: (month: string, direction: Direction) => void;
    onback: () => void;
    /** All categories with this phone's choices applied. */
    categories: readonly Category[];
    /** Pre-selected when adding (the category a filtered list was showing). */
    category?: string | null;
    /** Opens the recurring movement that created the movement being edited. */
    onviewrecurring?: (id: number) => void;
    /** Opens another movement, from the duplicate warning. */
    onviewmovement?: (id: number) => void;
    /** The account balance as shown (the last reading plus what is not sent); null when unknown. */
    balanceCents?: number | null;
    /** The month the balance is for (the current one). */
    balanceMonth?: string;
    hideAmounts?: boolean;
    /** The person this phone belongs to; null until it is connected. */
    person?: string | null;
  }
  let {
    storage,
    id,
    direction,
    ondone,
    onback,
    categories: all,
    category = null,
    onviewrecurring = () => {},
    onviewmovement = () => {},
    balanceCents = null,
    balanceMonth = '',
    hideAmounts = false,
    person = null,
  }: Props = $props();

  // The fields that take focus after a category or a date is picked.
  let amountInput = $state<HTMLInputElement>();
  let noteInput = $state<HTMLInputElement>();

  type Phase = 'loading' | 'ready' | 'missing' | 'error';

  let phase = $state<Phase>('loading');
  let loadError = $state('');
  // Only the starting type matters; later changes to the prop must not reset the form.
  let fields = $state<FormFields>(
    initialFields(
      null,
      today(),
      untrack(() => all),
      untrack(() => direction),
      untrack(() => category),
    ),
  );
  // The movement as it was saved, when editing: the balance already counts it.
  let saved = $state<BalanceMovement | null>(null);
  let errors = $state<FormErrors>({});
  let failure = $state('');
  let busy = $state(false);
  let confirmDelete = $state(false);
  // Where the money went: what was typed, and the accounts it can go to.
  const amountParsed = $derived(parseEuros(fields.amount));
  const detailEdit = createDetailState({
    storage: () => storage,
    person: () => person,
    category: () => fields.category,
    amountCents: () => (amountParsed.ok ? amountParsed.cents : null),
  });

  const detailMissing = $derived(
    detailEdit.kind !== null &&
      amountParsed.ok &&
      fields.category !== null &&
      (detailEdit.result === null || detailEdit.result.ok) &&
      detailState(
        fields.category,
        amountParsed.cents,
        detailEdit.result?.ok ? detailEdit.result.detail : null,
      ) === 'missing',
  );

  // The notes this category has had, for suggestions while the note is typed.
  let notes = $state<string[]>([]);
  // The tags used before (most recent first), for suggestions while a tag is typed, the text of the
  // tag being typed, and what was wrong with the last one added.
  let usedTags = $state<string[]>([]);
  let tagDraft = $state('');
  let tagError = $state('');

  $effect(() => {
    let stale = false;
    // Only a nicety: without them the field still takes any tag typed.
    storage.listTags().then(
      (found) => {
        if (!stale) usedTags = found;
      },
      () => {
        if (!stale) usedTags = [];
      },
    );
    return () => {
      stale = true;
    };
  });

  const tagProblemText = (problem: AddTagProblem): string =>
    problem === 'too-long'
      ? t('form.tagTooLong', { max: MAX_TAG_LENGTH })
      : problem === 'full'
        ? t('form.tagsFull', { max: MAX_TAGS })
        : t('form.tagForbidden');

  // Set when a recurring movement created the movement being edited.
  let fromRecurring = $state(false);
  let schedule = $state('');
  // Set once the recurring movement that created it is found: it can then be opened.
  let recurringId = $state<number | null>(null);

  $effect(() => {
    if (id === null) {
      phase = 'ready';
      return;
    }
    let stale = false;
    storage.getMovement(id).then(
      (movement) => {
        if (stale) return;
        if (!movement) {
          phase = 'missing';
          return;
        }
        fields = initialFields(movement, today(), all, direction);
        if (movement.detail) {
          detailEdit.restore(movement.detail);
        }
        saved = {
          direction: fields.direction,
          amountCents: movement.amountCents,
          date: movement.date,
        };
        fromRecurring = movement.recurringId !== undefined;
        if (movement.recurringId !== undefined) {
          // Only a nicety: the notice stands without what the schedule is.
          storage.getRecurring(movement.recurringId).then(
            (r) => {
              if (stale || !r) return;
              schedule = `${categoryLabel(r.category)} · ${scheduleText(r)}`;
              recurringId = r.id;
            },
            () => {},
          );
        }
        phase = 'ready';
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

  $effect(() => {
    const category = fields.category;
    if (category === null) {
      notes = [];
      return;
    }
    let stale = false;
    // Only a nicety: without the notes the field is a plain one.
    storage.listNotes(category).then(
      (found) => {
        if (!stale) notes = found;
      },
      () => {
        if (!stale) notes = [];
      },
    );
    return () => {
      stale = true;
    };
  });

  // The movements of the chosen day's month, to warn about a duplicate when adding. Only a
  // nicety: when they cannot be read there is simply no warning, and saving is never blocked.
  let sameMonth = $state<Movement[]>([]);
  $effect(() => {
    const date = fields.date;
    if (id !== null || !isDay(date)) {
      sameMonth = [];
      return;
    }
    let stale = false;
    storage.listMovements(monthOf(date)).then(
      (found) => {
        if (!stale) sameMonth = found;
      },
      () => {
        if (!stale) sameMonth = [];
      },
    );
    return () => {
      stale = true;
    };
  });
  const duplicate = $derived(id === null ? findDuplicate(fields, sameMonth) : null);

  // What the account would hold once this is saved; only with a valid amount and a known balance.
  const afterThis = $derived.by(() => {
    if (balanceCents === null || hideAmounts || !isDay(fields.date)) return null;
    const amount = parseEuros(fields.amount);
    if (!amount.ok || amount.cents <= 0) return null;
    return balanceAfter(
      balanceCents,
      balanceMonth,
      { direction: fields.direction, amountCents: amount.cents, date: fields.date },
      saved,
    );
  });

  const options = $derived([
    { value: 'expense' as const, label: t('form.expense') },
    { value: 'income' as const, label: t('form.income') },
  ]);
  const categories = $derived(selectableCategories(all, fields.direction, fields.category));

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    failure = '';
    // Text still waiting to become a tag is added now, so Save never loses what was typed.
    if (tagDraft.trim() !== '') {
      const added = addTag(fields.tags, tagDraft);
      if (!added.ok) {
        tagError = tagProblemText(added.problem);
        return;
      }
      fields.tags = added.tags;
      tagDraft = '';
    }
    const result = validateForm(fields, all);
    if (!result.ok) {
      errors = result.errors;
      return;
    }
    if (detailEdit.result && !detailEdit.result.ok) return;
    errors = {};
    busy = true;
    const detail = detailEdit.result?.ok ? detailEdit.result.detail : null;
    const value = detail ? { ...result.value, detail } : result.value;
    try {
      if (id === null) await storage.addMovement(value);
      else await storage.updateMovement(id, value);
      ondone(monthOf(result.value.date), fields.direction);
    } catch (e) {
      failure = errorMessage(e);
      busy = false;
    }
  }

  async function remove() {
    if (id === null) return;
    busy = true;
    failure = '';
    try {
      await storage.deleteMovement(id);
      ondone(monthOf(fields.date), fields.direction);
    } catch (e) {
      failure = errorMessage(e);
      busy = false;
      confirmDelete = false;
    }
  }
</script>

<main class="screen">
  <ScreenHeader title={t(id === null ? 'form.add' : 'form.edit')} {onback} />

  {#if phase === 'loading'}
    <p class="muted">{t('common.loading')}</p>
  {:else if phase === 'missing'}
    <p class="error" role="alert">{t('form.missing')}</p>
  {:else if phase === 'error'}
    <p class="error" role="alert">{t('form.loadError', { message: loadError })}</p>
  {:else}
    {#if fromRecurring}
      <div class="from-recurring" role="note">
        <span class="lead"><Icon name="repeat" size={20} color="var(--accent)" /></span>
        <div>
          <strong>{t('recurring.createdFrom')}</strong>
          <div class="muted help">
            {schedule ? `${schedule}. ` : ''}{t('recurring.createdHelp')}
          </div>
          {#if recurringId !== null}
            <button type="button" class="link" onclick={() => onviewrecurring(recurringId!)}>
              {t('recurring.view')}
            </button>
          {/if}
        </div>
      </div>
    {/if}
    <form onsubmit={submit} novalidate>
      <Tabs
        {options}
        value={fields.direction}
        onselect={(d) => (fields = withDirection(fields, d, all))}
        label={t('tabs.type')}
      />

      <CategoryPicker
        {categories}
        value={fields.category}
        error={errors.category}
        onpick={(name) => {
          fields.category = name;
          errors.category = undefined;
          // Faster entry: go straight on to the amount.
          amountInput?.focus();
        }}
      />

      <AmountField
        label={t('form.amount')}
        bind:value={fields.amount}
        bind:input={amountInput}
        error={errors.amount}
        oninput={() => (errors.amount = undefined)}
      />

      {#if afterThis !== null}
        <p class="after muted" data-testid="balance-after">
          {t('balance.after', { amount: formatCents(afterThis) })}
        </p>
      {/if}

      <DateField
        label={t('form.date')}
        bind:value={fields.date}
        error={errors.date}
        oninput={() => (errors.date = undefined)}
        onchange={() => {
          // A date picked in the calendar: go straight on to the note.
          if (isDay(fields.date)) noteInput?.focus();
        }}
      />

      {#if duplicate}
        <div class="duplicate" role="status" data-testid="duplicate-warning">
          <p>
            <span class="lead"><Icon name="triangle-alert" size={18} color="var(--balance)" /></span
            >
            <span>
              <strong>{t('form.duplicate.title')}</strong>
              {t('form.duplicate.text', {
                category: categoryLabel(duplicate.category),
                amount: formatCents(duplicate.amountCents),
                date: formatDayLong(duplicate.date),
              })}
            </span>
          </p>
          <button type="button" class="link" onclick={() => onviewmovement(duplicate.id)}>
            {t('form.duplicate.view')}
          </button>
        </div>
      {/if}

      <NoteField bind:value={fields.note} bind:input={noteInput} {notes} />

      <TagsField
        bind:tags={fields.tags}
        bind:draft={tagDraft}
        used={usedTags}
        error={tagError}
        onchange={() => (tagError = '')}
      />

      {#if detailEdit.kind !== null && person !== null}
        {#if detailEdit.accounts}
          <DetailSection
            kind={detailEdit.kind}
            snapshot={detailEdit.accounts}
            {person}
            amountCents={amountParsed.ok ? amountParsed.cents : null}
            amountText={fields.amount}
            bind:fields={detailEdit.fields}
            errors={detailEdit.result && !detailEdit.result.ok ? detailEdit.result.errors : {}}
            missing={detailMissing}
          />
        {:else}
          <p class="muted help">{t('detail.notLoaded')}</p>
        {/if}
      {/if}

      {#if failure}<p class="error" role="alert">{failure}</p>{/if}

      <div class="actions">
        <button
          class="btn btn-primary"
          type="submit"
          disabled={busy || (detailEdit.result !== null && !detailEdit.result.ok)}
          >{t('common.save')}</button
        >
        <button class="btn" type="button" onclick={onback} disabled={busy}
          >{t('common.cancel')}</button
        >
      </div>

      {#if id !== null}
        <ConfirmAction
          bind:confirming={confirmDelete}
          icon="trash"
          label={t('form.delete')}
          question={t('form.confirmDelete')}
          confirmLabel={t('form.yesDelete')}
          onconfirm={remove}
          {busy}
        />
      {/if}
    </form>
  {/if}
</main>

<style>
  /* A plain line of help under the amount, like the other hints: not a field. */
  .after {
    margin: var(--space-1) 0 0;
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
  }
  .from-recurring {
    display: flex;
    gap: var(--space-3);
    padding: var(--space-3);
    margin-bottom: var(--space-3);
    border: 1px solid var(--accent);
    border-radius: 0.6rem;
    background: color-mix(in srgb, var(--accent) 8%, transparent);
  }
  .lead {
    margin-top: 0.2rem;
  }
  .help {
    font-size: 0.85rem;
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
  .duplicate {
    margin: var(--space-3) 0 0;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--balance);
    border-radius: 0.6rem;
    font-size: 0.85rem;
  }
  .duplicate p {
    display: flex;
    gap: var(--space-2);
    align-items: flex-start;
    margin: 0;
  }
  .duplicate .lead {
    margin-top: 0.15rem;
  }
  .duplicate .link {
    margin-top: var(--space-1);
    font-size: 0.85rem;
  }
  .actions {
    display: flex;
    gap: var(--space-3);
    margin-top: var(--space-5);
  }
</style>
