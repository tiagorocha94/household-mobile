<script lang="ts" generics="T extends string">
  interface Props {
    /** The tabs, in order. */
    options: readonly { value: T; label: string }[];
    value: T;
    onselect: (value: T) => void;
    /** What the group of tabs is for, for screen readers. */
    label: string;
  }
  let { options, value, onselect, label }: Props = $props();
</script>

<div class="tabs" role="tablist" aria-label={label} style:--count={options.length}>
  {#each options as option (option.value)}
    <button
      type="button"
      role="tab"
      class="tab"
      class:active={value === option.value}
      aria-selected={value === option.value}
      onclick={() => onselect(option.value)}
    >
      {option.label}
    </button>
  {/each}
</div>

<style>
  .tabs {
    display: grid;
    grid-template-columns: repeat(var(--count), 1fr);
    margin: var(--space-3) 0;
    border-bottom: 1px solid var(--rule);
  }
  .tab {
    min-height: 2.75rem;
    padding: var(--space-2) var(--space-1);
    border: 0;
    border-bottom: 3px solid transparent;
    background: transparent;
    text-align: left;
    color: var(--muted);
  }
  .tab.active {
    border-bottom-color: var(--accent);
    color: var(--ink);
    font-weight: 600;
  }
</style>
