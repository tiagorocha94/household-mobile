<script lang="ts">
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { formatDay } from '../lib/date.ts';
  import { formatCents } from '../lib/money.ts';
  import type { MovementRow } from '../lib/view.ts';
  import { iconColorOn } from '../lib/color.ts';
  import Icon from './Icon.svelte';

  interface Props {
    rows: MovementRow[];
    onedit: (id: number) => void;
    /** Only a phone connected to the server can say where money went, so only then is it missing. */
    connected?: boolean;
  }
  let { rows, onedit, connected = false }: Props = $props();
</script>

<ul class="list">
  {#each rows as row (row.id)}
    <li>
      <button type="button" class="row" onclick={() => onedit(row.id)}>
        <span class="badge" style:background={row.color}>
          <Icon name={row.icon} size={16} color={iconColorOn(row.color)} />
        </span>
        <span class="text">
          <span class="category">
            {categoryLabel(row.category)}{#if row.unknownCategory}<span class="muted">
                · {t('movement.unknownCategory')}</span
              >{/if}
          </span>
          <span class="muted note">
            {formatDay(row.date)}
            {#if row.recurring}
              · <span class="recurring"><Icon name="repeat" size={14} />{t('recurring.tag')}</span>
            {/if}
            {row.note ? ` · ${row.note}` : ''}
          </span>
          {#if row.tags.length > 0}
            <span class="tags" data-testid="row-tags">
              {#each row.tags as tag (tag)}<span class="tag">{tag}</span>{/each}
            </span>
          {/if}
          {#if connected && row.detailMissing}
            <span class="missing" data-testid="detail-missing">
              <Icon name="triangle-alert" size={14} />{t('detail.missingTag')}
            </span>
          {/if}
        </span>
        <span
          class="amount"
          class:in={row.direction === 'income'}
          class:out={row.direction === 'expense'}
        >
          {row.direction === 'income' ? '+' : '−'}{formatCents(row.amountCents)}
        </span>
      </button>
    </li>
  {/each}
</ul>

<style>
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    border-bottom: 1px solid var(--rule);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    width: 100%;
    min-height: 2.875rem;
    padding: 0.1875rem 0;
    font-size: 0.9375rem;
    border: 0;
    background: transparent;
    text-align: left;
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
  .text {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }
  .category {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .note {
    font-size: 0.78rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .recurring {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    color: var(--accent);
    font-weight: 600;
    vertical-align: bottom;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-top: 0.1875rem;
  }
  .tag {
    display: inline-flex;
    align-items: center;
    height: 1.375rem;
    padding: 0 0.5rem;
    border-radius: 0.6875rem;
    background: color-mix(in srgb, var(--muted) 18%, transparent);
    color: var(--ink);
    font-size: 0.75rem;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .missing {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    align-self: flex-start;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--balance);
  }
  .amount {
    font-weight: 600;
    white-space: nowrap;
  }
</style>
