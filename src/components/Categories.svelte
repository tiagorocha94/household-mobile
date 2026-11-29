<script lang="ts">
  import { dropIndex, moveItem, saveOrder, withGroupOrder } from '../lib/category-order.ts';
  import { tick } from 'svelte';
  import { errorMessage } from '../lib/errors.ts';
  import { categoryLabel, t } from '../lib/i18n/index.ts';
  import type { Snippet } from 'svelte';
  import { untrack } from 'svelte';
  import {
    parseLimitInput,
    savePrefs,
    withPref,
    type CategoryPrefs,
  } from '../lib/category-prefs.ts';
  import type { Category } from '../lib/categories.ts';
  import { centsToInput } from '../lib/form.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import type { Direction } from '../lib/types.ts';
  import CategoryBadge from './CategoryBadge.svelte';
  import CategoryRow from './CategoryRow.svelte';
  import Icon from './Icon.svelte';
  import ScreenHeader from './ScreenHeader.svelte';
  import TypeTabs from './TypeTabs.svelte';

  interface Props {
    storage: Storage;
    /** All categories with this phone's choices applied. */
    categories: readonly Category[];
    prefs: CategoryPrefs;
    onprefs: (prefs: CategoryPrefs) => void;
    /** Called with the new order of all the categories after the person rearranges them. */
    onorder: (order: string[]) => void;
    onback: () => void;
    menu: Snippet;
  }
  let { storage, categories, prefs, onprefs, onorder, onback, menu }: Props = $props();

  // Each limit field starts from the stored limit and is then edited freely.
  let text = $state<Record<string, string>>(
    untrack(() =>
      Object.fromEntries(
        categories.map((c) => [
          c.name,
          c.monthlyLimitCents === undefined ? '' : centsToInput(c.monthlyLimitCents),
        ]),
      ),
    ),
  );
  let errors = $state<Record<string, string>>({});
  let failure = $state('');

  let tab = $state<Direction>('expense');
  // `categories` already has the switched-off ones last, as on every screen.
  const shown = $derived(categories.filter((c) => c.direction === tab));

  // Reorder mode: only the switched-on categories of the tab move; the rest stay below.
  let reordering = $state(false);
  let dragging = $state<string | null>(null);
  // The tab's names while a drag is under way, so the rows follow the finger before saving.
  let working = $state<string[] | null>(null);
  const movable = $derived(shown.filter((c) => c.enabled !== false));
  const switchedOff = $derived(shown.filter((c) => c.enabled === false));
  const movableShown = $derived(
    working === null
      ? movable
      : working.map((name) => movable.find((c) => c.name === name)!).filter(Boolean),
  );
  // How far the dragged row is from its place in the list: it follows the finger, the place is
  // kept (dashed) where it will land.
  let shift = $state(0);
  let lastY = 0;
  let grab = 0;
  let rows: Record<string, HTMLElement | undefined> = {};
  let list = $state<HTMLElement>();

  async function commitOrder(names: string[]) {
    failure = '';
    const next = withGroupOrder(
      categories.map((c) => c.name),
      names,
    );
    try {
      await saveOrder(storage, next);
      onorder(next);
    } catch (e) {
      failure = errorMessage(e);
    }
  }

  // Puts the dragged row under the finger, wherever its place in the list is now.
  function follow() {
    const box = dragging === null ? undefined : rows[dragging]?.getBoundingClientRect();
    if (!box) return;
    // The place (the list item) does not move; only the row inside it follows the finger.
    const placeMiddle = box.top + box.height / 2;
    shift = lastY - grab - placeMiddle;
  }

  function startDrag(event: PointerEvent, name: string) {
    event.preventDefault();
    // The list captures the pointer, not the handle: the handle's row moves in the DOM while it is
    // dragged, and a node that is moved loses its capture.
    list?.setPointerCapture(event.pointerId);
    const box = rows[name]?.getBoundingClientRect();
    lastY = event.clientY;
    grab = box ? lastY - (box.top + box.height / 2) : 0;
    shift = 0;
    dragging = name;
    working = movable.map((c) => c.name);
  }

  async function moveDrag(event: PointerEvent) {
    if (dragging === null || working === null) return;
    lastY = event.clientY;
    follow();
    const others = working.filter((n) => n !== dragging);
    const middles = others.map((n) => {
      const box = rows[n]?.getBoundingClientRect();
      return box ? box.top + box.height / 2 : 0;
    });
    const to = dropIndex(lastY, middles);
    const from = working.indexOf(dragging);
    if (to !== from) {
      working = moveItem(working, from, to);
      // The row's place changed: keep it under the finger.
      await tick();
      follow();
    }
  }

  async function endDrag() {
    const names = working;
    dragging = null;
    shift = 0;
    // The rows keep the dragged order until the saved one arrives, so nothing jumps back.
    if (names && names.join('\n') !== movable.map((c) => c.name).join('\n')) {
      await commitOrder(names);
    }
    working = null;
  }

  async function nudge(event: KeyboardEvent, name: string) {
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const names = movable.map((c) => c.name);
    const from = names.indexOf(name);
    const to = from + step;
    if (to < 0 || to >= names.length) return;
    await commitOrder(moveItem(names, from, to));
  }

  async function change(name: string, edit: Parameters<typeof withPref>[2]) {
    failure = '';
    const next = withPref(prefs, name, edit);
    try {
      await savePrefs(storage, next);
      onprefs(next);
    } catch (e) {
      failure = errorMessage(e);
    }
  }

  // The category whose limit is being typed; the others show it on their line.
  let editing = $state<string | null>(null);

  async function finishLimit(name: string) {
    await commitLimit(name);
    // A limit that cannot be read stays open, with the reason, until it is fixed.
    if (!errors[name] && editing === name) editing = null;
  }

  async function commitLimit(name: string) {
    const result = parseLimitInput(text[name] ?? '');
    if (!result.ok) {
      errors[name] = result.message;
      return;
    }
    delete errors[name];
    // Show the cleaned-up value, for example 150 as 150,00.
    text[name] = result.limitCents === null ? '' : centsToInput(result.limitCents);
    await change(name, { limitCents: result.limitCents });
  }
</script>

<main class="screen">
  <ScreenHeader title={t('menu.categories')} {onback} {menu} />

  <p class="muted help">{t('categories.help')}</p>
  {#if failure}<p class="error" role="alert">
      {t('categories.saveError', { message: failure })}
    </p>{/if}

  <TypeTabs {tab} ontab={(next) => (tab = next)} />

  <div class="bar">
    {#if reordering}
      <span class="muted help">{t('categories.reorderHelp')}</span>
      <button class="btn btn-primary" type="button" onclick={() => (reordering = false)}>
        {t('categories.done')}
      </button>
    {:else if movable.length > 1}
      <button class="btn" type="button" onclick={() => (reordering = true)}>
        {t('categories.reorder')}
      </button>
    {/if}
  </div>

  <div role="tabpanel" aria-label={t(tab === 'expense' ? 'tabs.expenses' : 'tabs.incomes')}>
    {#if reordering}
      <ul
        class="list"
        bind:this={list}
        onpointermove={moveDrag}
        onpointerup={endDrag}
        onpointercancel={endDrag}
      >
        {#each movableShown as c (c.name)}
          <li class="move" class:lifted={dragging === c.name} bind:this={rows[c.name]}>
            <div
              class="head"
              style:transform={dragging === c.name ? `translateY(${shift}px)` : undefined}
            >
              <CategoryBadge category={c} />
              <span class="name">{categoryLabel(c.name)}</span>
              <button
                class="handle"
                type="button"
                aria-label={t('categories.move', { name: categoryLabel(c.name) })}
                onpointerdown={(e) => startDrag(e, c.name)}
                onkeydown={(e) => nudge(e, c.name)}
              >
                <Icon name="grip-vertical" size={24} />
              </button>
            </div>
          </li>
        {/each}
      </ul>
      {#if switchedOff.length > 0}
        <p class="muted off-title">{t('categories.switchedOff')}</p>
        <ul class="list">
          {#each switchedOff as c (c.name)}
            <li class="off">
              <div class="head">
                <CategoryBadge category={c} />
                <span class="name">{categoryLabel(c.name)}</span>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    {:else}
      <ul class="list">
        {#each shown as c (c.name)}
          <CategoryRow
            category={c}
            bind:limit={text[c.name]}
            error={errors[c.name]}
            editing={editing === c.name}
            ontoggleedit={() => (editing = editing === c.name ? null : c.name)}
            onfinish={() => finishLimit(c.name)}
            onswitch={(on) => change(c.name, { enabled: on })}
          />
        {/each}
      </ul>
    {/if}
  </div>
</main>

<style>
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin: var(--space-3) 0 var(--space-2);
    min-height: 2.75rem;
  }
  .bar .help {
    margin: 0;
  }
  .bar .btn:first-child:last-child {
    margin-left: auto;
  }
  .move {
    /* A finger over the list must not select text or scroll it. */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  /* The place where the dragged row will land. */
  .move.lifted {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    outline: 2px dashed var(--accent);
    outline-offset: -2px;
  }
  /* The row itself, lifted and following the finger. */
  .move.lifted .head {
    position: relative;
    z-index: 1;
    background: var(--bg);
    border-radius: 10px;
    box-shadow: 0 8px 20px var(--shade);
    outline: 2px solid var(--accent);
    transition: none;
  }
  .handle {
    flex: none;
    width: 3rem;
    height: 3rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    /* The finger drags the row instead of scrolling the page. */
    touch-action: none;
    user-select: none;
    cursor: grab;
  }
  .off-title {
    margin: var(--space-4) 0 0;
    font-size: 0.85rem;
  }
  .help {
    font-size: 0.85rem;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--rule);
  }
  li.off .head {
    opacity: 0.55;
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
