<script lang="ts">
  import type { Category } from '../lib/categories.ts';
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import CategoryBadge from './CategoryBadge.svelte';
  import EuroInput from './EuroInput.svelte';

  interface Props {
    category: Category;
    /** The limit as typed ("" for none); only expense categories have one. */
    limit: string;
    /** Why the typed limit cannot be read, or nothing. */
    error?: string;
    /** Whether the limit field is open under the line. */
    editing: boolean;
    ontoggleedit: () => void;
    /** The limit field was left or Enter was pressed. */
    onfinish: () => void;
    onswitch: (on: boolean) => void;
  }
  let {
    category: c,
    limit = $bindable(),
    error,
    editing,
    ontoggleedit,
    onfinish,
    onswitch,
  }: Props = $props();

  const on = $derived(c.enabled !== false);
  const shown = $derived(limit ? `${limit} €` : t('categories.noLimit'));
</script>

<!-- One category on the Categories page: its name, its limit and whether it is on. -->
<li class:off={!on}>
  <div class="head">
    <CategoryBadge category={c} />
    <span class="name">{categoryLabel(c.name)}</span>
    {#if c.direction === 'expense'}
      <button
        class="limit"
        class:set={Boolean(limit)}
        type="button"
        aria-expanded={editing}
        aria-label={t('categories.limitButton', { name: categoryLabel(c.name), value: shown })}
        onclick={ontoggleedit}
      >
        {shown}
      </button>
    {/if}
    <label class="switch">
      <input
        type="checkbox"
        role="switch"
        checked={on}
        aria-label={t('categories.on', { name: categoryLabel(c.name) })}
        onchange={(e) => onswitch(e.currentTarget.checked)}
      />
    </label>
  </div>
  {#if c.direction === 'expense' && editing}
    <label class="limit-label" for={`limit-${c.name}`}>{t('categories.limitLabel')}</label>
    <EuroInput
      id={`limit-${c.name}`}
      placeholder={t('categories.noLimit')}
      bind:value={limit}
      aria-invalid={error ? 'true' : undefined}
      autofocus
      onblur={onfinish}
      onkeydown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  {/if}
</li>

<style>
  li {
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--rule);
  }
  li.off .head,
  li.off .limit-label {
    opacity: 0.55;
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .switch {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 2.75rem;
    min-height: 2.75rem;
    margin: 0;
  }
  .switch input {
    appearance: none;
    position: relative;
    width: 2.75rem;
    min-height: 0;
    height: 1.6rem;
    padding: 0;
    border-radius: 1rem;
    background: var(--rule);
    border: 0;
    cursor: pointer;
  }
  .switch input::after {
    content: '';
    position: absolute;
    top: 0.2rem;
    left: 0.2rem;
    width: 1.2rem;
    height: 1.2rem;
    border-radius: 50%;
    background: var(--bg);
    transition: transform 0.15s;
  }
  .switch input:checked {
    background: var(--accent);
  }
  .switch input:checked::after {
    transform: translateX(1.15rem);
  }
  .limit {
    border: 0;
    background: none;
    color: var(--muted);
    font-size: 0.85rem;
    min-height: 2.75rem;
    padding: 0 var(--space-2);
    max-width: 40%;
    overflow-wrap: anywhere;
    text-align: right;
  }
  .limit.set {
    color: var(--ink);
    font-weight: 600;
  }
  .limit-label {
    margin-top: var(--space-2);
  }
</style>
