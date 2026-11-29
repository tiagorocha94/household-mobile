<script lang="ts">
  import type { DueCredit } from '../lib/accounts.ts';
  import { formatMonth } from '../lib/date.ts';
  import { t } from '../lib/i18n/index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    due: readonly DueCredit[];
    onview: () => void;
  }
  let { due, onview }: Props = $props();

  const SHOWN = 3;
  const names = $derived(
    due
      .slice(0, SHOWN)
      .map((d) => d.name)
      .join(', ') + (due.length > SHOWN ? '…' : ''),
  );
</script>

<div class="notice" role="status" data-testid="credit-due">
  <span class="lead"><Icon name="landmark" size={20} color="var(--balance)" /></span>
  <div class="text">
    <strong>
      {due.length === 1
        ? t('creditDue.one', { month: formatMonth(due[0].month) })
        : t('creditDue.many', { count: due.length })}
    </strong>
    <span class="muted detail">{names}</span>
    <button type="button" class="view" onclick={onview}>{t('creditDue.view')}</button>
  </div>
</div>

<style>
  .notice {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-3);
    margin-bottom: var(--space-2);
    border: 1px solid var(--balance);
    border-radius: 0.6rem;
  }
  .lead {
    margin-top: 0.2rem;
  }
  .text {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }
  .detail {
    font-size: 0.85rem;
  }
  .view {
    align-self: flex-start;
    min-height: 2.75rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--accent);
    font-weight: 600;
    text-decoration: underline;
  }
</style>
