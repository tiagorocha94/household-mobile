<script lang="ts">
  import { UNDO_DELAY_MS, type DeletionState } from '../lib/deferred-delete.ts';
  import { t } from '../lib/i18n/index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    deletion: Exclude<DeletionState, null>;
    onundo: () => void;
    ondismiss: () => void;
  }
  let { deletion, onundo, ondismiss }: Props = $props();
</script>

<!-- Shown after a movement is deleted; the real delete waits until the bar goes away. -->
<div class="undo" role="status" data-testid="undo-bar">
  <div class="row">
    {#if deletion.kind === 'waiting'}
      <span class="text">{t('undo.deleted')}</span>
      <button class="action" type="button" onclick={onundo}>
        <Icon name="undo-2" size={18} />
        {t('undo.undo')}
      </button>
    {:else}
      <span class="text">{t('undo.failed', { message: deletion.message })}</span>
      <button class="action" type="button" onclick={ondismiss}>{t('undo.dismiss')}</button>
    {/if}
  </div>
  {#if deletion.kind === 'waiting'}
    {#key deletion.serial}
      <div class="track" aria-hidden="true">
        <div class="drain" style:animation-duration="{UNDO_DELAY_MS}ms"></div>
      </div>
    {/key}
  {/if}
</div>

<style>
  /* Above the floating add buttons, below the menu and the sheets. */
  .undo {
    position: fixed;
    left: var(--space-4);
    right: var(--space-4);
    bottom: calc(5.5rem + env(safe-area-inset-bottom));
    z-index: 5;
    border-radius: 0.6rem;
    background: var(--ink);
    color: var(--bg);
    overflow: hidden;
    box-shadow: 0 2px 8px var(--shade);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 3.25rem;
    padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  .action {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 2.75rem;
    padding: 0 var(--space-4);
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--bg);
    font-weight: 600;
    text-decoration: underline;
  }
  .track {
    height: 0.2rem;
    background: color-mix(in srgb, var(--bg) 25%, transparent);
  }
  .drain {
    height: 100%;
    background: var(--bg);
    transform-origin: left;
    animation-name: drain;
    animation-timing-function: linear;
    animation-fill-mode: forwards;
  }
  @keyframes drain {
    from {
      transform: scaleX(1);
    }
    to {
      transform: scaleX(0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .track {
      display: none;
    }
  }
</style>
