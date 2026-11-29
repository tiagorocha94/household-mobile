<script lang="ts">
  import { moneySplit, type AccountData } from '../lib/goals.ts';
  import { t } from '../lib/i18n/index.ts';
  import { formatCents } from '../lib/money.ts';

  interface Props {
    data: readonly AccountData[];
    /** Whether to list each account's money too: only when several are added up. */
    byAccount: boolean;
  }
  let { data, byAccount }: Props = $props();

  const slices = $derived(moneySplit(data));
  const total = $derived(slices.reduce((sum, s) => sum + s.cents, 0));
  // Slices are told apart by their order, so colour is never the only clue: each has a label.
  const shades = [1, 0.8, 0.6, 0.45, 0.32, 0.22];
  const shade = (i: number) => shades[Math.min(i, shades.length - 1)];
</script>

{#if slices.length > 0}
  <section aria-labelledby="where-title">
    <h2 id="where-title">{t('goals.whereMoney')}</h2>
    <p class="big">{formatCents(total)}</p>
    <div class="split" role="img" aria-label={t('goals.whereMoney')}>
      {#each slices as s, i (i)}
        <span
          class="piece"
          class:free={s.goal === null}
          style:flex={s.cents}
          style:opacity={s.goal === null ? undefined : shade(i)}
        ></span>
      {/each}
    </div>
    <ul>
      {#each slices as s, i (i)}
        <li>
          <span
            class="dot"
            class:free={s.goal === null}
            style:opacity={s.goal === null ? undefined : shade(i)}
          ></span>
          <span class="name">{s.goal ?? t('goals.freeToAssign')}</span>
          <span class="muted">{s.percent} %</span>
          <strong>{formatCents(s.cents)}</strong>
        </li>
      {/each}
    </ul>
    <p class="muted note">{t('goals.splitNote')}</p>

    {#if byAccount}
      <h2>{t('goals.byAccount')}</h2>
      <ul>
        {#each data as d (d.account.id)}
          <li>
            <span class="name">{d.account.name}</span>
            <strong>{formatCents(d.balance.balanceCents)}</strong>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  h2 {
    margin: var(--space-5) 0 var(--space-1);
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .big {
    margin: 0 0 var(--space-2);
    font-size: 1.3rem;
    font-weight: 600;
  }
  .split {
    display: flex;
    gap: 2px;
    height: 0.9rem;
    overflow: hidden;
    border-radius: 999px;
  }
  .piece {
    min-width: 2px;
    background: var(--accent);
  }
  .piece.free,
  .dot.free {
    background: var(--rule);
  }
  ul {
    list-style: none;
    margin: var(--space-2) 0 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--rule);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .dot {
    flex: none;
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
    background: var(--accent);
  }
  .note {
    margin: var(--space-2) 0 0;
    font-size: 0.8rem;
  }
</style>
