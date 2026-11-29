<script lang="ts">
  import type { ReadStamp } from '../lib/goals-text.ts';
  import { t } from '../lib/i18n/index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** When the answer on screen was read; null before anything was read. */
    stamp: ReadStamp | null;
    /** True while the server is being asked again. */
    loading: boolean;
    /** Why the last read failed, in words, when the screen is showing an older answer. */
    failure: string | null;
    onrefresh: () => void;
  }
  let { stamp, loading, failure, onrefresh }: Props = $props();
</script>

<!-- The same line and button on every screen that reads the household's data from the server. -->
<p class="muted fresh">
  {#if stamp}
    {stamp.today
      ? t('read.updatedToday', { time: stamp.time })
      : t('read.updatedOn', { date: stamp.date, time: stamp.time })}
  {/if}
  {#if loading}
    <span role="status">· {t('read.updating')}</span>
  {:else if failure}
    <span role="alert">· {failure}</span>
  {/if}
</p>
{#if !loading}
  <button class="btn refresh" type="button" onclick={onrefresh}>
    <Icon name="refresh-cw" size={16} />
    {t('read.refresh')}
  </button>
{/if}

<style>
  .fresh {
    margin: var(--space-2) 0 0;
    font-size: 0.8rem;
  }
  .refresh {
    margin-top: var(--space-1);
    border-color: transparent;
    color: var(--accent);
    font-weight: 600;
  }
</style>
