<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import { runs, type ServerModules } from '../lib/server-modules.ts';
  import { MENU_ITEMS, type MenuItem, type Screen } from '../lib/navigation.ts';
  import { APP_NAME } from '../lib/app.ts';
  import { APP_VERSION } from '../lib/version.ts';
  import Icon from './Icon.svelte';

  interface Props {
    current: Screen['name'];
    open: boolean;
    onopen: () => void;
    onclose: () => void;
    onnavigate: (screen: Screen) => void;
    /** The household's pages come from the server, so they show only once the phone is connected. */
    connected: boolean;
    /** The modules the server runs; the pages of the others are left out. */
    modules?: ServerModules;
  }
  let { current, open, onopen, onclose, onnavigate, connected, modules = null }: Props = $props();

  const cashflowItems = $derived(MENU_ITEMS.filter((i) => i.group === 'cashflow'));
  const shown = (group: MenuItem['group']) =>
    MENU_ITEMS.filter((i) => i.group === group && runs(modules, i.module));
  const accountsItems = $derived(connected ? shown('accounts') : []);
  const plansItems = $derived(connected ? shown('plans') : []);
  const appItems = $derived(MENU_ITEMS.filter((i) => i.group === 'app'));

  function pick(screen: Screen) {
    onclose();
    onnavigate(screen);
  }
</script>

<svelte:window onkeydown={(e) => open && e.key === 'Escape' && onclose()} />

<button
  class="btn btn-icon"
  type="button"
  aria-label={t('common.menu')}
  aria-expanded={open}
  onclick={onopen}
>
  <Icon name="menu" size={24} />
</button>
{#if open}
  <button class="backdrop" type="button" aria-label={t('common.closeMenu')} onclick={onclose}
  ></button>
  <nav class="drawer" aria-label={t('common.pages')}>
    <div class="brand">
      <strong>{APP_NAME}</strong>
      <span class="muted">v{APP_VERSION}</span>
    </div>
    {#snippet entries(items: readonly MenuItem[])}
      <ul>
        {#each items as item (item.label)}
          <li>
            <button
              type="button"
              class="item"
              aria-current={item.screen.name === current ? 'page' : undefined}
              onclick={() => pick(item.screen)}
            >
              <Icon name={item.icon} size={20} />
              {t(item.label)}
            </button>
          </li>
        {/each}
      </ul>
    {/snippet}
    {#if connected}
      <p class="heading">{t('menu.groupCashflow')}</p>
    {/if}
    {@render entries(cashflowItems)}
    {#if accountsItems.length > 0}
      <div class="group">
        <p class="heading">{t('menu.groupAccounts')}</p>
      </div>
      {@render entries(accountsItems)}
    {/if}
    {#if plansItems.length > 0}
      <div class="group">
        <p class="heading">{t('menu.groupPlans')}</p>
        <p class="note muted">{t('menu.groupPlansNote')}</p>
      </div>
      {@render entries(plansItems)}
    {/if}
    <div class="group">{@render entries(appItems)}</div>
  </nav>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 10;
    border: 0;
    background: rgb(0 0 0 / 0.4);
  }
  .drawer {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 11;
    width: min(80vw, 18rem);
    background: var(--bg);
    box-shadow: 4px 0 24px rgb(0 0 0 / 0.3);
    padding-top: env(safe-area-inset-top);
    display: flex;
    flex-direction: column;
  }
  .brand {
    display: flex;
    flex-direction: column;
    padding: var(--space-5) var(--space-4) var(--space-4);
    border-bottom: 1px solid var(--rule);
    font-size: 1.3rem;
  }
  .brand .muted {
    font-size: 0.85rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: var(--space-1) 0 var(--space-2);
  }
  .heading {
    margin: var(--space-3) var(--space-4) 0;
    font-size: 0.75rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .group {
    margin-top: var(--space-2);
    border-top: 1px solid var(--rule);
  }
  .note {
    margin: 0 var(--space-4);
    font-size: 0.8rem;
  }
  .item {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 3rem;
    padding: 0 var(--space-4);
    border: 0;
    border-left: 4px solid transparent;
    background: transparent;
    text-align: left;
  }
  .item[aria-current='page'] {
    border-left-color: var(--accent);
    font-weight: 600;
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
</style>
