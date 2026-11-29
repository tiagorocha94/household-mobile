<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';

  interface Props extends HTMLInputAttributes {
    /** The amount as typed. */
    value: string;
    /** The input itself, so the screen can move focus to it. */
    input?: HTMLInputElement;
  }
  let { value = $bindable(), input = $bindable(), ...rest }: Props = $props();
</script>

<!-- An amount typed in euros: the currency sits at the end of the field, as the amounts do everywhere. -->
<span class="euro">
  <input bind:this={input} bind:value inputmode="decimal" autocomplete="off" {...rest} />
  <span class="sign" aria-hidden="true">€</span>
</span>

<style>
  .euro {
    position: relative;
    display: block;
  }
  input {
    padding-right: 2.5rem;
  }
  .sign {
    position: absolute;
    right: var(--space-3);
    top: 50%;
    transform: translateY(-50%);
    color: var(--muted);
    pointer-events: none;
  }
</style>
