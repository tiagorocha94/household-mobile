<script lang="ts">
  interface Props {
    label: string;
    /** The day as `YYYY-MM-DD` (empty while it is being typed). */
    value: string;
    error?: string;
    /** Called when the person types, so the form can clear the error. */
    oninput?: () => void;
    /** Called when a day is picked in the calendar. */
    onchange?: () => void;
    /** The id of the input, for the label (the fields of one form need different ones). */
    id?: string;
  }
  let {
    label,
    value = $bindable(),
    error,
    oninput = () => {},
    onchange = () => {},
    id = 'date',
  }: Props = $props();
</script>

<label for={id}>{label}</label>
<input {id} type="date" bind:value {oninput} {onchange} aria-invalid={error ? 'true' : undefined} />
{#if error}<p class="error" role="alert">{error}</p>{/if}
