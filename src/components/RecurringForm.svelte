<script lang="ts">
  import { untrack } from 'svelte';
  import type { Category } from '../lib/categories.ts';
  import { formatDay, formatDayLong, isDay, today } from '../lib/date.ts';
  import { errorMessage } from '../lib/errors.ts';
  import { selectableCategories, withDirection } from '../lib/form.ts';
  import { t } from '../lib/i18n/index.ts';
  import { MAX_PER_RUN, type Frequency } from '../lib/recurring.ts';
  import {
    createdNow,
    initialRecurringFields,
    validateRecurringForm,
    type RecurringErrors,
    type RecurringFields,
  } from '../lib/recurring-form.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { Recurring } from '../lib/types.ts';
  import { createDetailState } from '../lib/detail-state.svelte.ts';
  import { parseEuros } from '../lib/money.ts';
  import CategoryPicker from './CategoryPicker.svelte';
  import DetailSection from './DetailSection.svelte';
  import Icon from './Icon.svelte';
  import AmountField from './AmountField.svelte';
  import ConfirmAction from './ConfirmAction.svelte';
  import DateField from './DateField.svelte';
  import NoteField from './NoteField.svelte';
  import TagsField from './TagsField.svelte';
  import { commitTagDraft } from '../lib/tag-text.ts';
  import Switch from './Switch.svelte';
  import ScreenHeader from './ScreenHeader.svelte';
  import Tabs from './Tabs.svelte';

  interface Props {
    storage: Storage;
    /** The recurring movement to edit, or null to add one. */
    id: number | null;
    /** All categories with this phone's choices applied. */
    categories: readonly Category[];
    /** Called after a save or a delete. */
    ondone: () => void;
    onback: () => void;
    /** The person this phone belongs to; null until it is connected. */
    person?: string | null;
  }
  let { storage, id, categories: all, ondone, onback, person = null }: Props = $props();

  let amountInput = $state<HTMLInputElement>();

  type Phase = 'loading' | 'ready' | 'missing' | 'error';
  let phase = $state<Phase>('loading');
  let loadError = $state('');
  let fields = $state<RecurringFields>(
    initialRecurringFields(
      null,
      today(),
      untrack(() => all),
    ),
  );
  let loaded = $state<Recurring | null>(null);
  let errors = $state<RecurringErrors>({});
  let failure = $state('');
  let busy = $state(false);
  let confirmDelete = $state(false);
  // The less used options (pause, end date) are folded away; the summary tells what they hold.
  let moreOpen = $state(false);
  // The notes this category has had, for suggestions while the note is typed.
  let notes = $state<string[]>([]);
  // The tags used before, for suggestions; the text of the tag being typed; the last problem.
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
  // Where the money goes, as far as it is known beforehand, and the accounts it can go to.
  // Asking first allows no amount; the amounts of the split are then not checked against one.
  const amountParsed = $derived(parseEuros(fields.amount));
  const detailEdit = createDetailState({
    storage: () => storage,
    person: () => person,
    category: () => fields.category,
    amountCents: () => (amountParsed.ok ? amountParsed.cents : null),
  });

  $effect(() => {
    if (id === null) {
      phase = 'ready';
      return;
    }
    let stale = false;
    storage.getRecurring(id).then(
      (rule) => {
        if (stale) return;
        if (!rule) {
          phase = 'missing';
          return;
        }
        loaded = rule;
        fields = initialRecurringFields(rule, today(), all);
        if (rule.detail) {
          detailEdit.restore(rule.detail);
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

  const typeOptions = $derived([
    { value: 'expense' as const, label: t('form.expense') },
    { value: 'income' as const, label: t('form.income') },
  ]);
  const frequencyOptions = $derived([
    { value: 'monthly' as Frequency, label: t('recurringForm.monthly') },
    { value: 'yearly' as Frequency, label: t('recurringForm.yearly') },
  ]);
  const categories = $derived(selectableCategories(all, fields.direction, fields.category));

  const moreSummary = $derived(
    [
      t(fields.active ? 'recurringForm.active' : 'recurring.paused'),
      isDay(fields.endDate)
        ? t('recurring.endsOn', { date: formatDayLong(fields.endDate) })
        : t('recurringForm.noEndDate'),
    ].join(' · '),
  );

  // What saving a new recurring movement creates now (a first date in the past is caught up).
  const created = $derived(
    id === null && isDay(fields.date)
      ? createdNow(fields.frequency, fields.date, today(), fields.endDate, fields.active)
      : null,
  );

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    failure = '';
    const committed = commitTagDraft(fields.tags, tagDraft);
    if (!committed.ok) {
      tagError = committed.message;
      return;
    }
    fields.tags = committed.tags;
    tagDraft = '';
    const result = validateRecurringForm(fields, all);
    if (!result.ok) {
      errors = result.errors;
      // An error on a folded field must be seen.
      if (result.errors.endDate) moreOpen = true;
      return;
    }
    if (detailEdit.result && !detailEdit.result.ok) return;
    errors = {};
    busy = true;
    const detail = detailEdit.result?.ok ? detailEdit.result.detail : null;
    const value = detail ? { ...result.value, detail } : result.value;
    try {
      if (id === null) await storage.addRecurring(value);
      else await storage.updateRecurring(id, value);
      // One that is already due (new, or edited to a date that is today or past) creates its
      // movements or its reminder now, not at the next open.
      if (id !== null || created) await storage.generateDueRecurring(today());
      ondone();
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
      await storage.deleteRecurring(id);
      ondone();
    } catch (e) {
      failure = errorMessage(e);
      busy = false;
      confirmDelete = false;
    }
  }
</script>

<main class="screen">
  <ScreenHeader title={t(id === null ? 'recurringForm.add' : 'recurringForm.edit')} {onback} />

  {#if phase === 'loading'}
    <p class="muted">{t('common.loading')}</p>
  {:else if phase === 'missing'}
    <p class="error" role="alert">{t('recurringForm.missing')}</p>
  {:else if phase === 'error'}
    <p class="error" role="alert">{t('recurringForm.loadError', { message: loadError })}</p>
  {:else}
    {#if loaded}
      <p class="info muted">{t('recurringForm.editInfo', { date: formatDay(loaded.nextDue) })}</p>
    {/if}
    <form onsubmit={submit} novalidate>
      <Tabs
        options={typeOptions}
        value={fields.direction}
        onselect={(d) => (fields = { ...fields, ...withDirection(fields, d, all) })}
        label={t('tabs.type')}
      />

      <Switch
        id="auto"
        bind:checked={fields.auto}
        label={t('recurringForm.auto')}
        help={t(fields.auto ? 'recurringForm.autoHelpOn' : 'recurringForm.autoHelpOff')}
      />

      <CategoryPicker
        {categories}
        value={fields.category}
        error={errors.category}
        onpick={(name) => {
          fields.category = name;
          errors.category = undefined;
          amountInput?.focus();
        }}
      />

      <AmountField
        label={t(fields.auto ? 'form.amount' : 'recurringForm.amountOptional')}
        bind:value={fields.amount}
        bind:input={amountInput}
        error={errors.amount}
        oninput={() => (errors.amount = undefined)}
      />
      {#if !fields.auto}<p class="muted help">{t('recurringForm.amountAskHelp')}</p>{/if}

      <h2 class="section">{t('recurringForm.when')}</h2>

      <p class="label">{t('recurringForm.repeats')}</p>
      <Tabs
        options={frequencyOptions}
        value={fields.frequency}
        onselect={(f) => (fields.frequency = f)}
        label={t('recurringForm.repeats')}
      />

      <DateField
        label={t(id === null ? 'recurringForm.firstDate' : 'recurringForm.repeatsFrom')}
        bind:value={fields.date}
        error={errors.date}
        oninput={() => (errors.date = undefined)}
      />
      <p class="muted help">
        {t(
          fields.frequency === 'monthly' ? 'recurringForm.helpMonthly' : 'recurringForm.helpYearly',
        )}
      </p>

      <div class="more">
        <button
          type="button"
          class="more-head"
          aria-expanded={moreOpen}
          aria-controls="more-options"
          onclick={() => (moreOpen = !moreOpen)}
        >
          <span class="more-text">
            <span class="more-title">{t('recurringForm.more')}</span>
            <span class="muted more-summary">{moreSummary}</span>
          </span>
          <span class="chevron" class:open={moreOpen}><Icon name="chevron-down" size={22} /></span>
        </button>
        {#if moreOpen}
          <div id="more-options" class="more-body">
            <Switch
              id="active"
              bind:checked={fields.active}
              label={t('recurringForm.active')}
              help={t('recurringForm.activeHelp')}
            />

            <label for="end-date">{t('recurringForm.endDate')}</label>
            <input
              id="end-date"
              type="date"
              bind:value={fields.endDate}
              oninput={() => (errors.endDate = undefined)}
              aria-invalid={errors.endDate ? 'true' : undefined}
            />
            {#if errors.endDate}<p class="error" role="alert">{errors.endDate}</p>{/if}
            <p class="muted help">{t('recurringForm.endDateHelp')}</p>
          </div>
        {/if}
      </div>

      <NoteField bind:value={fields.note} {notes} />
      <p class="muted help">{t('recurringForm.noteHelp')}</p>

      <TagsField
        bind:tags={fields.tags}
        bind:draft={tagDraft}
        used={usedTags}
        error={tagError}
        onchange={() => (tagError = '')}
      />
      <p class="muted help">{t('recurringForm.tagsHelp')}</p>

      {#if detailEdit.kind !== null && person !== null && detailEdit.accounts}
        <DetailSection
          kind={detailEdit.kind}
          snapshot={detailEdit.accounts}
          {person}
          amountCents={amountParsed.ok ? amountParsed.cents : null}
          amountText={fields.amount}
          bind:fields={detailEdit.fields}
          errors={detailEdit.result && !detailEdit.result.ok ? detailEdit.result.errors : {}}
          withValues={false}
        />
      {/if}

      {#if created !== null}
        <p class="created" role="status" data-testid="created-now">
          <Icon name="repeat" size={18} color="var(--accent)" />
          <span>
            {#if !fields.active}
              {t('recurringForm.willAddPaused')}
            {:else if !fields.auto}
              {#if created === 0}
                {t('recurringForm.willAskNone', { date: formatDay(fields.date) })}
              {:else if created >= MAX_PER_RUN}
                {t('recurringForm.willAskCap', { count: created })}
              {:else if created === 1}
                {t('recurringForm.willAskOne')}
              {:else}
                {t('recurringForm.willAskMany', { count: created })}
              {/if}
            {:else if created === 0}
              {t('recurringForm.willAddNone', { date: formatDay(fields.date) })}
            {:else if created >= MAX_PER_RUN}
              {t('recurringForm.willAddCap', { count: created })}
            {:else if created === 1}
              {t('recurringForm.willAddOne')}
            {:else}
              {t('recurringForm.willAddMany', { count: created })}
            {/if}
          </span>
        </p>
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
          question={t('recurringForm.confirmDelete')}
          confirmLabel={t('form.yesDelete')}
          onconfirm={remove}
          {busy}
        />
      {/if}
    </form>
  {/if}
</main>

<style>
  .info {
    margin: 0 0 var(--space-2);
    font-size: 0.85rem;
  }
  .help {
    margin: var(--space-1) 0 0;
    font-size: 0.85rem;
  }
  .section {
    margin: var(--space-5) 0 0;
    padding-top: var(--space-3);
    border-top: 1px solid var(--rule);
    font-size: 0.85rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .more {
    margin-top: var(--space-4);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
    padding: 0 var(--space-3);
  }
  .more-head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 3.5rem;
    padding: var(--space-2) 0;
    border: 0;
    background: transparent;
    text-align: left;
    color: var(--ink);
  }
  .more-text {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }
  .more-title {
    font-weight: 600;
  }
  .more-summary {
    font-size: 0.85rem;
  }
  .chevron {
    display: inline-flex;
    flex: none;
  }
  .chevron.open {
    transform: rotate(180deg);
  }
  .more-body {
    padding-bottom: var(--space-3);
    border-top: 1px solid var(--rule);
  }
  .created {
    display: flex;
    gap: var(--space-2);
    align-items: flex-start;
    margin: var(--space-3) 0 0;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
    font-size: 0.85rem;
  }
  .actions {
    display: flex;
    gap: var(--space-3);
    margin-top: var(--space-5);
  }
</style>
