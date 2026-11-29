<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    onclose: () => void;
    children: Snippet;
    footer?: Snippet;
  }
  let { title, onclose, children, footer }: Props = $props();

  let panel = $state<HTMLElement>();
  // Focus moves into the sheet when it opens, so a screen reader starts there.
  $effect(() => panel?.focus());
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="veil" role="presentation" onclick={onclose}></div>
<div
  class="sheet"
  role="dialog"
  aria-modal="true"
  aria-label={title}
  tabindex="-1"
  bind:this={panel}
>
  <header>
    <h2>{title}</h2>
    <button class="btn btn-icon" type="button" onclick={onclose} aria-label={t('sheet.close')}>
      <Icon name="x" size={24} />
    </button>
  </header>
  <div class="body">{@render children()}</div>
  {#if footer}<footer>{@render footer()}</footer>{/if}
</div>

<style>
  .veil {
    position: fixed;
    inset: 0;
    background: var(--shade);
    z-index: 20;
  }
  .sheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    max-height: 85dvh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    border-radius: 18px 18px 0 0;
    box-shadow: 0 -6px 24px var(--shade);
    z-index: 21;
    outline: none;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--space-2) var(--space-2) 0 var(--space-4);
  }
  h2 {
    margin: 0;
    font-size: 1.25rem;
  }
  header .btn {
    border: 0;
  }
  .body {
    flex: 1;
    overflow-y: auto;
    padding: 0 var(--space-4);
  }
  footer {
    display: flex;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4) calc(var(--space-3) + env(safe-area-inset-bottom));
    border-top: 1px solid var(--rule);
  }
  footer :global(.grow) {
    flex: 1;
  }
</style>
