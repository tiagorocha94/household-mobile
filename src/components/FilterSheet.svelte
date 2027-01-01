<script lang="ts">
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import {
    filterChoices,
    selectedCount,
    setCategories,
    tagChoices,
    toggleCategory,
  } from '../lib/movement-filter.ts';
  import type { Category } from '../lib/categories.ts';
  import { iconColorOn } from '../lib/color.ts';
  import type { Direction } from '../lib/types.ts';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';
  import Tabs from './Tabs.svelte';

  interface Props {
    /** All categories in this phone's order. */
    categories: readonly Category[];
    selected: readonly string[];
    /** How many movements the current choice lists, for the confirm button. */
    matching: number;
    onchange: (selected: string[]) => void;
    /** The tags chosen; a movement is listed when it has any of them. */
    tags: readonly string[];
    /** Every tag used, the most recently used first. */
    usedTags: readonly string[];
    ontags: (tags: string[]) => void;
    onclose: () => void;
  }
  let { categories, selected, matching, onchange, tags, usedTags, ontags, onclose }: Props =
    $props();

  const tagOptions = $derived(tagChoices(usedTags, tags));

  // Which type's categories are on show; the choices of both types are kept.
  let tab = $state<Direction>('expense');
  const choices = $derived(filterChoices(categories, tab, selected));
  const names = $derived(choices.map((c) => c.name));
  const expenseCount = $derived(
    selectedCount(filterChoices(categories, 'expense', selected), selected),
  );
  const incomeCount = $derived(
    selectedCount(filterChoices(categories, 'income', selected), selected),
  );
  const withCount = (label: string, count: number) => (count > 0 ? `${label} · ${count}` : label);
  const options = $derived([
    { value: 'expense' as const, label: withCount(t('tabs.expenses'), expenseCount) },
    { value: 'income' as const, label: withCount(t('tabs.incomes'), incomeCount) },
  ]);
</script>

<Sheet title={t('filter.title')} {onclose}>
  <Tabs {options} value={tab} onselect={(next) => (tab = next)} label={t('tabs.type')} />

  <div class="bar">
    <span class="muted small">{t('filter.selectedTotal', { count: selected.length })}</span>
    <span class="actions">
      <button
        class="link"
        type="button"
        onclick={() => onchange(setCategories(selected, names, true))}
      >
        {t('filter.selectAll')}
      </button>
      <button
        class="link"
        type="button"
        onclick={() => onchange(setCategories(selected, names, false))}
      >
        {t('filter.clear')}
      </button>
    </span>
  </div>

  <ul class="list" aria-label={t(tab === 'expense' ? 'tabs.expenses' : 'tabs.incomes')}>
    {#each choices as c (c.name)}
      <li>
        <label>
          <span class="badge" style:background={c.color}>
            <Icon name={c.icon} size={16} color={iconColorOn(c.color)} />
          </span>
          <span class="name">{categoryLabel(c.name)}</span>
          <input
            type="checkbox"
            checked={selected.includes(c.name)}
            onchange={() => onchange(toggleCategory(selected, c.name))}
          />
        </label>
      </li>
    {/each}
  </ul>
  <p class="muted small hint">{t('filter.hint')}</p>

  <section class="tags" aria-labelledby="filter-tags">
    <div class="bar">
      <h3 id="filter-tags">{t('filter.tags')}</h3>
      {#if tags.length > 0}
        <span class="actions">
          <span class="muted small">{t('filter.tagsChosen', { count: tags.length })}</span>
          <button class="link" type="button" onclick={() => ontags([])}>
            {t('filter.clear')}
          </button>
        </span>
      {/if}
    </div>
    {#if tagOptions.length === 0}
      <p class="muted small">{t('filter.tagsNone')}</p>
    {:else}
      <ul class="tagrow">
        {#each tagOptions as tag (tag)}
          <li>
            <button
              type="button"
              class="chip"
              class:on={tags.includes(tag)}
              aria-pressed={tags.includes(tag)}
              onclick={() => ontags(toggleCategory(tags, tag))}>{tag}</button
            >
          </li>
        {/each}
      </ul>
      <p class="muted small hint">{t('filter.tagsHint')}</p>
    {/if}
  </section>

  {#snippet footer()}
    <button
      class="btn"
      type="button"
      onclick={() => {
        onchange([]);
        ontags([]);
      }}>{t('filter.reset')}</button
    >
    <button class="btn btn-primary grow" type="button" onclick={onclose}>
      {t(matching === 1 ? 'filter.showOne' : 'filter.show', { count: matching })}
    </button>
  {/snippet}
</Sheet>

<style>
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
  .small {
    font-size: 0.85rem;
  }
  .actions {
    display: flex;
    align-items: center;
    flex: none;
  }
  .link {
    min-height: 2.75rem;
    padding: 0 var(--space-2);
    border: 0;
    background: transparent;
    color: var(--accent);
    font-weight: 600;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    border-bottom: 1px solid var(--rule);
  }
  label {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 3rem;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    flex: none;
  }
  .name {
    flex: 1;
  }
  input[type='checkbox'] {
    width: 1.5rem;
    height: 1.5rem;
    min-height: 0;
    padding: 0;
    accent-color: var(--accent);
  }
  .tags h3 {
    margin: var(--space-3) 0 0;
    font-size: 1rem;
  }
  /* The category rows have a rule under each; the tag chips are not rows. */
  .actions .small {
    margin: 0;
  }
  .tagrow li {
    border-bottom: 0;
  }
  .tagrow {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    list-style: none;
    margin: var(--space-2) 0 0;
    padding: 0;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    height: 2.125rem;
    padding: 0 0.625rem;
    border: 1px solid var(--rule);
    border-radius: 1.0625rem;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 0.9375rem;
  }
  .chip.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    font-weight: 600;
  }
  .hint {
    margin: var(--space-3) 0;
  }
</style>
