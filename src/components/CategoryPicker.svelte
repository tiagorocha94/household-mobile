<script lang="ts">
  import type { Category } from '../lib/categories.ts';
  import { iconColorOn } from '../lib/color.ts';
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** The categories to offer. */
    categories: readonly Category[];
    /** The picked category's name, or null. */
    value: string | null;
    onpick: (name: string) => void;
    error?: string;
  }
  let { categories, value, onpick, error }: Props = $props();
</script>

<p class="label" id="category-label">{t('form.category')}</p>
<div class="grid" role="radiogroup" aria-labelledby="category-label">
  {#each categories as c (c.name)}
    <button
      type="button"
      role="radio"
      class="cat"
      class:picked={value === c.name}
      aria-checked={value === c.name}
      onclick={() => onpick(c.name)}
    >
      <span class="badge" style:background={c.color}>
        <Icon name={c.icon} size={20} color={iconColorOn(c.color)} />
      </span>
      <span class="name">{categoryLabel(c.name)}</span>
    </button>
  {/each}
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<style>
  .grid {
    display: grid;
    /* minmax(0, ...) lets a column be narrower than its longest word, which then breaks. */
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
  }
  .cat {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    min-height: 2.75rem;
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
    background: transparent;
    text-align: left;
  }
  .cat.picked {
    border: 2px solid var(--accent);
    font-weight: 600;
  }
  .name {
    min-width: 0;
    overflow-wrap: anywhere;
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
</style>
