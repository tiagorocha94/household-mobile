<script lang="ts">
  import { categoryLook, type Category } from '../lib/categories.ts';
  import { iconColorOn } from '../lib/color.ts';
  import { formatDay } from '../lib/date.ts';
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { formatCents } from '../lib/money.ts';
  import type { Pending } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    pending: readonly Pending[];
    categories: readonly Category[];
    onopen: (id: number) => void;
  }
  let { pending, categories, onopen }: Props = $props();

  const look = (name: string) => categoryLook(name, categories);
</script>

<section class="pending" aria-label={t('pending.title', { count: pending.length })}>
  <p class="head">
    <strong class="title">
      <Icon name="bell" size={18} />
      {t('pending.title', { count: pending.length })}
    </strong>
    <span class="muted">{t('pending.notCounted')}</span>
  </p>
  <ul class="list">
    {#each pending as p (p.id)}
      {@const c = look(p.category)}
      <li>
        <button type="button" class="row" onclick={() => onopen(p.id)}>
          <span class="badge" style:background={c.color}>
            <Icon name={c.icon} size={20} color={iconColorOn(c.color)} />
          </span>
          <span class="text">
            <span class="category">{categoryLabel(p.category)}</span>
            <span class="muted note">
              {formatDay(p.dueDate)} · {t('recurring.asksFirst')}{p.note ? ` · ${p.note}` : ''}
            </span>
          </span>
          <span class="amount muted">
            {p.amountCents === null
              ? '—'
              : `${c.direction === 'income' ? '+' : '−'}${formatCents(p.amountCents)}`}
          </span>
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  .pending {
    margin: var(--space-2) 0 var(--space-3);
    padding: var(--space-1) var(--space-3);
    border: 1px dashed var(--muted);
    border-radius: 0.6rem;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    margin: var(--space-2) 0 0;
    font-size: 0.85rem;
  }
  .title {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font-size: 1rem;
    color: var(--accent);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li {
    border-top: 1px solid var(--rule);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 3.5rem;
    padding: var(--space-2) 0;
    border: 0;
    background: transparent;
    text-align: left;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.25rem;
    height: 2.25rem;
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
    font-size: 0.85rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .amount {
    font-weight: 600;
    white-space: nowrap;
  }
</style>
