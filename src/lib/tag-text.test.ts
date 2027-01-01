import { describe, expect, it } from 'vitest';
import { commitTagDraft } from './tag-text.ts';

describe('commitTagDraft', () => {
  it('leaves the tags alone when nothing is typed', () => {
    expect(commitTagDraft(['kids'], '  ')).toEqual({ ok: true, tags: ['kids'] });
  });

  it('adds the typed text as a cleaned tag', () => {
    expect(commitTagDraft(['kids'], ' Holiday')).toEqual({ ok: true, tags: ['holiday', 'kids'] });
  });

  it('says why a text cannot be added', () => {
    expect(commitTagDraft([], 'a,b')).toMatchObject({
      ok: false,
      message: expect.stringMatching(/comma/),
    });
    expect(commitTagDraft([], 'x'.repeat(30))).toMatchObject({
      ok: false,
      message: expect.stringMatching(/24/),
    });
    expect(commitTagDraft(['a', 'b', 'c'], 'd')).toMatchObject({
      ok: false,
      message: expect.stringMatching(/3 tags/),
    });
  });
});
