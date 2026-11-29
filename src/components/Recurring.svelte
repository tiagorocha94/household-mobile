<script lang="ts">
  import type { Snippet } from 'svelte';
  import { categoryLook, type Category } from '../lib/categories.ts';
  import { iconColorOn } from '../lib/color.ts';
  import { formatDay, formatDayLong } from '../lib/date.ts';
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import { settle, type Loaded } from '../lib/loading.ts';
  import { formatCents } from '../lib/money.ts';
  import { isEnded, monthlyTotals } from '../lib/recurring-list.ts';
  import { scheduleText } from '../lib/recurring-text.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { Recurring } from '../lib/types.ts';
  import EmptyState from './EmptyState.svelte';
  import Icon from './Icon.svelte';
  import ScreenHeader from './ScreenHeader.svelte';

  interface Props {
    storage: Storage;
    /** All categories with this phone's choices applied. */
    categories: readonly Category[];
    onadd: () => void;
    onedit: (id: number) => void;
    onback: () => void;
    menu: Snippet;
  }
  let { storage, categories, onadd, onedit, onback, menu }: Props = $props();

  let loaded = $state<Loaded<Recurring[]>>({ kind: 'loading' });

  $effect(() => {
    let stale = false;
    settle(
      storage.listRecurring(),
      (state) => (loaded = state),
      () => stale,
    );
    return () => {
      stale = true;
    };
  });

  /** How a rule looks in the list: its category's icon and colour, or the unknown one. */
  const look = (name: string) => categoryLook(name, categories);
</script>

<main class="screen recurring">
  <ScreenHeader title={t('menu.recurring')} {onback} {menu} />

  {#if loaded.kind === 'loading'}
    <p class="muted">{t('common.loading')}</p>
  {:else if loaded.kind === 'error'}
    <p class="error" role="alert">{t('recurring.loadError', { message: loaded.message })}</p>
  {:else if loaded.value.length === 0}
    <EmptyState
      icon="repeat"
      title={t('recurring.noneTitle')}
      text={t('recurring.none')}
      actionLabel={t('recurring.add')}
      onaction={onadd}
    />
  {:else}
    {@const totals = monthlyTotals(loaded.value, categories)}
    <p class="muted help">{t('recurring.intro')}</p>
    {#if totals.incomeCents > 0 || totals.expenseCents > 0}
      <p class="totals" data-testid="recurring-totals">
        <span class="muted">{t('recurring.monthly')}:</span>
        {#if totals.incomeCents > 0}<strong class="in">+{formatCents(totals.incomeCents)}</strong
          >{/if}
        {#if totals.expenseCents > 0}<strong class="out">−{formatCents(totals.expenseCents)}</strong
          >{/if}
      </p>
    {/if}
    <ul class="list">
      {#each loaded.value as r (r.id)}
        {@const c = look(r.category)}
        <li class:dim={!r.active || isEnded(r)}>
          <button type="button" class="row" onclick={() => onedit(r.id)}>
            <span class="badge" style:background={c.color}>
              <Icon name={c.icon} size={20} color={iconColorOn(c.color)} />
            </span>
            <span class="text">
              <span class="category">{categoryLabel(r.category)}</span>
              <span class="muted note">
                {scheduleText(r)}{isEnded(r) || !r.active
                  ? ''
                  : ` · ${t('recurring.next', { date: formatDay(r.nextDue) })}`}{r.note
                  ? ` · ${r.note}`
                  : ''}
              </span>
            </span>
            <span class="side">
              <span
                class="amount"
                class:in={c.direction === 'income'}
                class:out={c.direction === 'expense'}
              >
                {r.amountCents === null
                  ? '—'
                  : `${c.direction === 'income' ? '+' : '−'}${formatCents(r.amountCents)}`}
              </span>
              {#if r.active && !r.auto}
                <span class="muted note tag"
                  ><Icon name="bell" size={14} />{t('recurring.asksFirst')}</span
                >
              {/if}
              {#if !r.active}
                <span class="muted note tag"
                  ><Icon name="pause" size={14} />{t('recurring.paused')}</span
                >
              {/if}
              {#if r.endDate !== null}
                <span class="muted note tag">
                  <Icon name="calendar" size={14} />
                  {t(isEnded(r) ? 'recurring.ended' : 'recurring.endsOn', {
                    date: formatDayLong(r.endDate),
                  })}
                </span>
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  <!-- An empty list has its own button; the floating one is for when there is a list. -->
  {#if !(loaded.kind === 'ready' && loaded.value.length === 0)}
    <div class="adds">
      <button class="btn btn-primary" type="button" onclick={onadd}>
        <Icon name="plus" size={20} />
        {t('recurring.add')}
      </button>
    </div>
  {/if}
</main>

<style>
  /* Room under the content for the floating add button. */
  .recurring {
    padding-bottom: calc(5.5rem + env(safe-area-inset-bottom));
  }
  .help {
    margin: 0 0 var(--space-2);
    font-size: 0.85rem;
  }
  .totals {
    margin: 0 0 var(--space-1);
    font-size: 0.9rem;
  }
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
  /* The amount with the labels under it, on the right. At a very large font the labels wrap. */
  .side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex: none;
    max-width: 50%;
  }
  .tag {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    font-weight: 600;
    text-align: right;
    white-space: normal;
    overflow: visible;
  }
  .dim {
    opacity: 0.6;
  }
  .amount {
    font-weight: 600;
    white-space: nowrap;
  }
  .adds {
    position: fixed;
    right: var(--space-4);
    bottom: calc(var(--space-4) + env(safe-area-inset-bottom));
  }
  .adds .btn {
    box-shadow: 0 2px 8px var(--shade);
  }
</style>
