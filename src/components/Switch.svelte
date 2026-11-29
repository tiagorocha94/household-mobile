<script lang="ts">
  interface Props {
    id: string;
    checked: boolean;
    label: string;
    help?: string;
    disabled?: boolean;
    onchange?: (checked: boolean) => void;
  }
  let { id, checked = $bindable(), label, help, disabled = false, onchange }: Props = $props();
</script>

<div class="switch">
  <div class="text">
    <label for={id} id="{id}-label">{label}</label>
    {#if help}<p class="muted help" id="{id}-help">{help}</p>{/if}
  </div>
  <button
    {id}
    type="button"
    role="switch"
    {disabled}
    class="track"
    class:on={checked}
    aria-checked={checked}
    aria-labelledby="{id}-label"
    aria-describedby={help ? `${id}-help` : undefined}
    onclick={() => {
      checked = !checked;
      onchange?.(checked);
    }}
  >
    <span class="knob"></span>
  </button>
</div>

<style>
  .switch {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 3.5rem;
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--rule);
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  label {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: var(--ink);
  }
  .help {
    margin: 0;
    font-size: 0.85rem;
  }
  .track {
    position: relative;
    flex: none;
    width: 3rem;
    min-height: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border: 0;
    background: transparent;
  }
  .track::before {
    content: '';
    position: absolute;
    left: 0;
    top: 50%;
    width: 3rem;
    height: 1.75rem;
    transform: translateY(-50%);
    border-radius: 999px;
    background: var(--rule);
    border: 1px solid var(--muted);
  }
  .track.on::before {
    background: var(--accent);
    border-color: var(--accent);
  }
  .knob {
    position: absolute;
    top: 50%;
    left: 0.25rem;
    width: 1.25rem;
    height: 1.25rem;
    transform: translateY(-50%);
    border-radius: 50%;
    background: var(--bg);
    box-shadow: 0 1px 2px var(--shade);
    transition: left 0.15s;
  }
  .track.on .knob {
    left: 1.5rem;
  }
  .track:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
