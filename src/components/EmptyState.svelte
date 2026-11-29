<script lang="ts">
  import type { IconName } from '../lib/icons.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** A small icon above the title. */
    icon?: IconName;
    title: string;
    /** What to do next, or why there is nothing, in a sentence or two. */
    text?: string;
    /** The button that does it; a screen with nothing to do about it has none. */
    actionLabel?: string;
    onaction?: () => void;
  }
  let { icon, title, text, actionLabel, onaction }: Props = $props();
</script>

<!-- What a screen shows when there is nothing yet: what to do next, with the button for it when there is one. -->
<section class="empty" data-testid="empty-state">
  {#if icon}<Icon name={icon} size={36} color="var(--accent)" />{/if}
  <h2>{title}</h2>
  {#if text}<p class="muted">{text}</p>{/if}
  {#if actionLabel && onaction}
    <button class="btn btn-primary" type="button" onclick={onaction}>
      <Icon name="plus" size={20} />
      {actionLabel}
    </button>
  {/if}
</section>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-6) var(--space-2) var(--space-5);
  }
  h2 {
    margin: 0;
    font-size: 1.35rem;
    line-height: 1.2;
  }
  p {
    margin: 0;
  }
</style>
