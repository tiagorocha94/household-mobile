<script lang="ts">
  import { suggestNotes } from '../lib/note-suggest.ts';
  import { t } from '../lib/i18n/index.ts';

  interface Props {
    /** The note as typed. */
    value: string;
    /** Past notes of the same category, newest first. */
    notes: readonly string[];
    /** The input itself, so the form can move focus to it. */
    input?: HTMLInputElement;
  }
  let { value = $bindable(), notes, input = $bindable() }: Props = $props();

  let focused = $state(false);
  // A suggestion picked, or Escape pressed: closed until the person types again.
  let dismissed = $state(false);

  const suggestions = $derived(suggestNotes(notes, value));
  const open = $derived(focused && !dismissed && suggestions.length > 0);

  function pick(note: string) {
    value = note;
    dismissed = true;
    input?.focus();
  }
</script>

<div class="note">
  <input
    id="note"
    bind:this={input}
    bind:value
    autocomplete="off"
    role="combobox"
    aria-expanded={open}
    aria-controls="note-suggestions"
    aria-autocomplete="list"
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
    oninput={() => (dismissed = false)}
    onkeydown={(e) => {
      if (e.key === 'Escape' && open) {
        e.stopPropagation();
        dismissed = true;
      }
    }}
  />
  {#if open}
    <ul id="note-suggestions" role="listbox" aria-label={t('form.suggestions')}>
      {#each suggestions as note (note)}
        <li role="presentation">
          <!-- pointerdown keeps the input focused, so the list is still there when the tap lands. -->
          <button
            type="button"
            role="option"
            aria-selected="false"
            onpointerdown={(e) => e.preventDefault()}
            onclick={() => pick(note)}
          >
            {note}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .note {
    position: relative;
  }
  ul {
    position: absolute;
    z-index: 5;
    left: 0;
    right: 0;
    top: 100%;
    margin: var(--space-1) 0 0;
    padding: 0;
    list-style: none;
    background: var(--bg);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
    box-shadow: 0 4px 16px var(--shade);
    overflow: hidden;
  }
  li + li {
    border-top: 1px solid var(--rule);
  }
  button {
    display: block;
    width: 100%;
    min-height: 2.75rem;
    padding: var(--space-2) var(--space-3);
    border: 0;
    background: transparent;
    text-align: left;
    color: var(--ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button:hover {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
</style>
