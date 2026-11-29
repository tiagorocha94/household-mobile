<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../lib/i18n/index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    onback: () => void;
    /** The hamburger menu, when the page has one. */
    menu?: Snippet;
  }
  let { title, onback, menu }: Props = $props();
</script>

<header class="bar app-bar">
  {#if menu}
    {@render menu()}
  {:else}
    <button class="btn btn-icon" type="button" onclick={onback} aria-label={t('common.back')}>
      <Icon name="chevron-left" size={24} />
    </button>
  {/if}
  <h1>{title}</h1>
</header>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  h1 {
    margin: 0;
    font-size: 1.5rem;
  }
</style>
