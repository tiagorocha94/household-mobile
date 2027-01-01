// The words for a tag that cannot be added, and the "add what is still typed" step both forms
// take before saving. Kept apart from tags.ts, which stays free of any text.
import { t } from './i18n/index.ts';
import { addTag, MAX_TAG_LENGTH, MAX_TAGS, type AddTagProblem } from './tags.ts';

/** The message for a tag that could not be added. */
export function tagProblemText(problem: AddTagProblem): string {
  return problem === 'too-long'
    ? t('form.tagTooLong', { max: MAX_TAG_LENGTH })
    : problem === 'full'
      ? t('form.tagsFull', { max: MAX_TAGS })
      : t('form.tagForbidden');
}

/**
 * Adds the text still being typed to the chosen tags, so saving never loses it. Nothing typed
 * leaves the tags as they are; a text that cannot be a tag gives the message to show.
 */
export function commitTagDraft(
  tags: readonly string[],
  draft: string,
): { ok: true; tags: string[] } | { ok: false; message: string } {
  if (draft.trim() === '') return { ok: true, tags: [...tags] };
  const added = addTag(tags, draft);
  return added.ok ? added : { ok: false, message: tagProblemText(added.problem) };
}
