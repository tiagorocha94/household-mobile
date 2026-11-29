<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import NoteInput from './NoteInput.svelte';

  interface Props {
    value: string;
    /** Past notes of the same category, newest first. */
    notes: readonly string[];
    /** The input itself, so the form can move focus to it. */
    input?: HTMLInputElement;
  }
  let { value = $bindable(), notes, input = $bindable() }: Props = $props();
</script>

<label for="note">{t('form.note')}</label>
<NoteInput bind:value bind:input {notes} />
