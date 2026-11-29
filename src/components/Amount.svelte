<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import { formatCents } from '../lib/money.ts';
  import { placeholderAmount } from '../lib/privacy-display.ts';

  interface Props {
    cents: number;
    /** Hidden: a blurred made-up figure is drawn instead, and screen readers say "Hidden". */
    hide: boolean;
    /** Written before a shown amount (a plus or minus sign; pass the amount without its sign), never before a hidden one. */
    sign?: string;
  }
  let { cents, hide, sign = '' }: Props = $props();
</script>

{#if hide}
  <span class="blurred" aria-hidden="true" data-testid="blurred-amount">{placeholderAmount()}</span
  ><span class="sr-only">{t('privacy.hiddenAmount')}</span>
{:else}
  {sign}{formatCents(cents)}
{/if}

<style>
  .blurred {
    filter: blur(0.35em);
    user-select: none;
    pointer-events: none;
  }
</style>
