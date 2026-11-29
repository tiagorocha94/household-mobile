<script lang="ts">
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { formatDay } from '../lib/date.ts';
  import type { PendingSummary } from '../lib/pending-notice.ts';
  import Icon from './Icon.svelte';

  interface Props {
    summary: PendingSummary;
    onreview: () => void;
    ondismiss: () => void;
  }
  let { summary, onreview, ondismiss }: Props = $props();

  const SHOWN = 3;
  const detail = $derived(
    summary.categories.slice(0, SHOWN).map(categoryLabel).join(', ') +
      (summary.categories.length > SHOWN ? '…' : '') +
      (summary.dueDate ? ` · ${t('pending.due', { date: formatDay(summary.dueDate) })}` : ''),
  );
</script>

<div class="notice" role="status" data-testid="pending-notice">
  <span class="lead"><Icon name="bell" size={20} color="var(--accent)" /></span>
  <div class="text">
    <strong>
      {summary.count === 1
        ? t('pending.toConfirmOne')
        : t('pending.toConfirm', { count: summary.count })}
    </strong>
    <span class="muted detail">{detail}</span>
    <button type="button" class="view" onclick={onreview}>{t('pending.review')}</button>
  </div>
  <button
    type="button"
    class="btn btn-icon close"
    onclick={ondismiss}
    aria-label={t('recurring.dismiss')}
  >
    <Icon name="x" size={20} />
  </button>
</div>

<style>
  .notice {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-3);
    margin-bottom: var(--space-2);
    border: 1px dashed var(--accent);
    border-radius: 0.6rem;
    background: color-mix(in srgb, var(--accent) 8%, transparent);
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
  .close {
    margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) 0 0;
  }
</style>
