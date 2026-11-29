<script lang="ts">
  import { t } from '../lib/i18n/index.ts';

  interface Props {
    /** True while the first read is under way. */
    loading: boolean;
    /** What to say while reading, for this screen. */
    loadingText: string;
    /** Why there is nothing to show, in words. */
    failure: string;
    /** False when asking again cannot help, such as before the phone is connected. */
    canRetry: boolean;
    onretry: () => void;
  }
  let { loading, loadingText, failure, canRetry, onretry }: Props = $props();
</script>

<!-- What a server-read screen shows before it has any answer: reading, or why there is none. -->
{#if loading}
  <p class="muted" role="status">{loadingText}</p>
{:else}
  <p class="muted" role="alert">{failure}</p>
  {#if canRetry}
    <button class="btn" type="button" onclick={onretry}>{t('read.retry')}</button>
  {/if}
{/if}
