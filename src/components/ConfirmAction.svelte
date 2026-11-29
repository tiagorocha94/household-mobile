<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import Icon from './Icon.svelte';
  import type { IconName } from '../lib/icons.ts';

  interface Props {
    /** The button that asks (for example "Delete"). */
    label: string;
    /** The question shown before the action is done. */
    question: string;
    /** The button that does it. */
    confirmLabel: string;
    /** Called when the person confirms. */
    onconfirm: () => void;
    /** Disables the confirm button while the action runs. */
    busy?: boolean;
    /** A line shown beside the asking button, before the question. */
    help?: string;
    /** An icon for the asking button. */
    icon?: IconName;
    /** Whether the question is showing; the form can close it when the action fails. */
    confirming?: boolean;
  }
  let {
    label,
    question,
    confirmLabel,
    onconfirm,
    busy = false,
    help,
    icon,
    confirming = $bindable(false),
  }: Props = $props();
</script>

<!-- An action that cannot be taken back (delete, skip) asks once more first. -->
<div class="danger">
  {#if confirming}
    <p>{question}</p>
    <button class="btn btn-danger" type="button" onclick={onconfirm} disabled={busy}>
      {confirmLabel}
    </button>
    <button class="btn" type="button" onclick={() => (confirming = false)}>{t('form.keep')}</button>
  {:else}
    {#if help}<p class="muted help">{help}</p>{/if}
    <button class="btn btn-danger" type="button" onclick={() => (confirming = true)}>
      {#if icon}<Icon name={icon} size={18} />{/if}
      {label}
    </button>
  {/if}
</div>

<style>
  .danger {
    margin-top: var(--space-6);
    padding-top: var(--space-4);
    border-top: 1px solid var(--rule);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
  }
  .danger p {
    flex-basis: 100%;
    margin: 0;
  }
  .help {
    font-size: 0.85rem;
  }
</style>
