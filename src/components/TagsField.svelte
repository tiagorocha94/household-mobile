<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import { addTag, cleanTag, MAX_TAGS, suggestTags, tagProblem } from '../lib/tags.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** The tags chosen so far (cleaned and sorted). */
    tags: string[];
    /** What is being typed; not a tag until it is added (Enter, a tap, or Save). */
    draft: string;
    /** Every tag used before, the most recently used first. */
    used: readonly string[];
    /** A message about the text last added, or empty. */
    error?: string;
    /** Called when the person changes the tags or types, so the form can clear the error. */
    onchange?: () => void;
  }
  let {
    tags = $bindable(),
    draft = $bindable(),
    used,
    error = '',
    onchange = () => {},
  }: Props = $props();

  let input = $state<HTMLInputElement>();

  const full = $derived(tags.length >= MAX_TAGS);
  const suggestions = $derived(full ? [] : suggestTags(used, draft, tags));
  // Typed text that is not one of the tags used before, and could be a tag: offered as "+ Add".
  const typed = $derived(cleanTag(draft));
  const canAdd = $derived(
    !full &&
      typed !== '' &&
      tagProblem(draft) === null &&
      !used.includes(typed) &&
      !tags.includes(typed),
  );

  function add(text: string): boolean {
    const result = addTag(tags, text);
    if (!result.ok) return false;
    tags = result.tags;
    draft = '';
    onchange();
    return true;
  }

  function remove(tag: string) {
    tags = tags.filter((x) => x !== tag);
    onchange();
    input?.focus();
  }
</script>

<div class="head">
  <label for="tags">{t('form.tags')}</label>
  <span class="count muted">{t('form.tagsCount', { count: tags.length, max: MAX_TAGS })}</span>
</div>

<!-- A click anywhere in the box goes to the input, like a plain field. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="box" class:invalid={error !== ''} onclick={() => input?.focus()}>
  {#each tags as tag (tag)}
    <span class="chip on">
      {tag}
      <button
        type="button"
        class="x"
        aria-label={t('form.tagsRemove', { tag })}
        onclick={(e) => {
          e.stopPropagation();
          remove(tag);
        }}
      >
        <Icon name="x" size={14} />
      </button>
    </span>
  {/each}
  {#if !full}
    <input
      id="tags"
      bind:this={input}
      bind:value={draft}
      autocomplete="off"
      autocapitalize="none"
      enterkeyhint="done"
      placeholder={tags.length === 0 ? t('form.tagsPlaceholder') : ''}
      aria-invalid={error ? 'true' : undefined}
      oninput={onchange}
      onkeydown={(e) => {
        if (e.key === 'Enter' && draft.trim() !== '') {
          // Add the tag; Enter does not save the form while text is waiting to become a tag.
          e.preventDefault();
          add(draft);
        } else if (e.key === 'Backspace' && draft === '' && tags.length > 0) {
          tags = tags.slice(0, -1);
          onchange();
        }
      }}
    />
  {/if}
</div>

{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if full}
  <p class="muted help">{t('form.tagsFull', { max: MAX_TAGS })}</p>
{:else if suggestions.length > 0 || canAdd}
  <div class="row" role="group" aria-label={t('form.tagsUsed')}>
    {#each suggestions as tag (tag)}
      <!-- pointerdown keeps the input focused, so the keyboard stays open. -->
      <button
        type="button"
        class="chip"
        onpointerdown={(e) => e.preventDefault()}
        onclick={() => add(tag)}>{tag}</button
      >
    {/each}
    {#if canAdd}
      <button
        type="button"
        class="chip add"
        onpointerdown={(e) => e.preventDefault()}
        onclick={() => add(draft)}>{t('form.tagsAdd', { tag: typed })}</button
      >
    {/if}
  </div>
{/if}

<style>
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .count {
    margin-top: var(--space-4);
    font-size: 0.85rem;
  }
  .box {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
    min-height: 3rem;
    padding: 0.3125rem var(--space-2);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
  }
  .box:focus-within {
    border-color: var(--accent);
    outline: 1px solid var(--accent);
  }
  .box.invalid {
    border-color: var(--out);
  }
  /* The input is bare inside the box: the box draws the border. */
  .box input {
    flex: 1;
    min-width: 6rem;
    width: auto;
    min-height: 2.125rem;
    padding: 0 var(--space-1);
    border: 0;
    outline: 0;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    height: 2.125rem;
    padding: 0 0.625rem;
    border: 1px solid var(--rule);
    border-radius: 1.0625rem;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 0.875rem;
    white-space: nowrap;
  }
  .chip.on {
    padding-right: 0.25rem;
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .chip.add {
    border-style: dashed;
    color: var(--accent);
  }
  .x {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.625rem;
    height: 1.625rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: inherit;
  }
  /* One line that scrolls sideways, so the suggestions never push the Save button away. */
  .row {
    display: flex;
    gap: 0.375rem;
    margin-top: var(--space-2);
    overflow-x: auto;
    padding-bottom: var(--space-1);
  }
  .row .chip {
    flex: none;
  }
  .help {
    margin: var(--space-1) 0 0;
    font-size: 0.85rem;
  }
</style>
