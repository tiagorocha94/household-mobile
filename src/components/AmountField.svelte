<script lang="ts">
  import EuroInput from './EuroInput.svelte';

  interface Props {
    /** The label text. */
    label: string;
    /** The amount as typed. */
    value: string;
    /** The message to show when the amount is not valid. */
    error?: string;
    /** Called when the person types, so the form can clear the error. */
    oninput?: () => void;
    /** The input itself, so the form can move focus to it. */
    input?: HTMLInputElement;
    /** Focus the field when the screen opens. */
    autofocus?: boolean;
  }
  let {
    label,
    value = $bindable(),
    error,
    oninput = () => {},
    input = $bindable(),
    autofocus = false,
  }: Props = $props();
</script>

<label for="amount">{label}</label>
<EuroInput
  id="amount"
  bind:input
  bind:value
  {oninput}
  placeholder="0,00"
  {autofocus}
  aria-invalid={error ? 'true' : undefined}
/>
{#if error}<p class="error" role="alert">{error}</p>{/if}
