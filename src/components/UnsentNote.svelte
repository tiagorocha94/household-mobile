<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** How many entries not sent yet are counted in the figures on screen. */
    count: number;
  }
  let { count }: Props = $props();
</script>

<!-- Shown on every screen that adds the phone's unsent entries to what the server said. -->
{#if count > 0}
  <p class="note" data-testid="unsent-note" role="status">
    <Icon name="clock" size={16} />
    <span>{count === 1 ? t('read.unsent.one') : t('read.unsent.many', { n: count })}</span>
  </p>
{/if}

<style>
  .note {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    margin: var(--space-2) 0 0;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--out);
    border-radius: 0.6rem;
    font-size: 0.85rem;
  }
  .note :global(svg) {
    flex: none;
    margin-top: 0.1rem;
  }
</style>
