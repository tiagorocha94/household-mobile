import { describe, expect, it } from 'vitest';
import {
  addTag,
  cleanTag,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  normalizeTags,
  parseTags,
  suggestTags,
  tagProblem,
  tagsJson,
} from './tags.ts';

describe('cleanTag', () => {
  it('trims, collapses inner spaces and lowers the case', () => {
    expect(cleanTag('  Summer   Holiday ')).toBe('summer holiday');
  });
});

describe('tagProblem', () => {
  it('accepts a normal tag, accents included', () => {
    expect(tagProblem('férias')).toBeNull();
  });

  it('refuses an empty tag', () => {
    expect(tagProblem('   ')).toBe('empty');
  });

  it('refuses a comma, a bar and a control character, which the server refuses too', () => {
    expect(tagProblem('a,b')).toBe('forbidden-character');
    expect(tagProblem('a|b')).toBe('forbidden-character');
    expect(tagProblem('a\u0007b')).toBe('forbidden-character');
  });

  it('counts characters, not bytes, against the limit of 24', () => {
    expect(tagProblem('ã'.repeat(MAX_TAG_LENGTH))).toBeNull();
    expect(tagProblem('ã'.repeat(MAX_TAG_LENGTH + 1))).toBe('too-long');
  });
});

describe('normalizeTags', () => {
  it('cleans, drops duplicates (also by case) and sorts', () => {
    expect(normalizeTags(['Kids', ' holiday', 'KIDS'])).toEqual(['holiday', 'kids']);
  });

  it('gives an empty list for no tags', () => {
    expect(normalizeTags([])).toEqual([]);
  });

  it('allows exactly three tags and refuses four', () => {
    expect(normalizeTags(['a', 'b', 'c'])).toHaveLength(MAX_TAGS);
    expect(() => normalizeTags(['a', 'b', 'c', 'd'])).toThrow(/at most 3/);
  });

  it('counts a duplicate once toward the limit', () => {
    expect(normalizeTags(['a', 'A', 'b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('throws for an unusable tag instead of dropping it', () => {
    expect(() => normalizeTags(['ok', ''])).toThrow(/invalid tag/);
    expect(() => normalizeTags(['a,b'])).toThrow(/forbidden-character/);
  });
});

describe('kept tags', () => {
  it('round trips through JSON, and none is null', () => {
    expect(parseTags(tagsJson(['holiday', 'kids']))).toEqual(['holiday', 'kids']);
    expect(tagsJson([])).toBeNull();
    expect(tagsJson(undefined)).toBeNull();
  });

  it('reads nothing usable as no tags', () => {
    for (const bad of [null, undefined, '', 'nope', '{}', '[1]', '["a,b"]', '["a","b","c","d"]']) {
      expect(parseTags(bad)).toEqual([]);
    }
  });
});

describe('suggestTags', () => {
  const used = ['holiday', 'kids', 'house', 'school trip'];

  it('offers every tag, in the given order, before anything is typed', () => {
    expect(suggestTags(used, '')).toEqual(used);
  });

  it('puts the tags that start with the text first, then the ones that contain it', () => {
    expect(suggestTags(used, 'ho')).toEqual(['holiday', 'house', 'school trip']);
  });

  it('ignores case and accents', () => {
    expect(suggestTags(['férias'], 'FERI')).toEqual(['férias']);
  });

  it('leaves out the tags already chosen', () => {
    expect(suggestTags(used, '', ['Kids'])).toEqual(['holiday', 'house', 'school trip']);
  });

  it('stops at the limit', () => {
    expect(suggestTags(used, '', [], 2)).toEqual(['holiday', 'kids']);
  });
});

describe('addTag', () => {
  it('adds a cleaned tag and keeps the order', () => {
    expect(addTag(['kids'], ' Holiday ')).toEqual({ ok: true, tags: ['holiday', 'kids'] });
  });

  it('changes nothing for a tag that is already chosen, whatever its case', () => {
    expect(addTag(['kids'], 'KIDS')).toEqual({ ok: true, tags: ['kids'] });
  });

  it('refuses a fourth tag, but still accepts one already chosen when full', () => {
    expect(addTag(['a', 'b', 'c'], 'd')).toEqual({ ok: false, problem: 'full' });
    expect(addTag(['a', 'b', 'c'], 'a')).toEqual({ ok: true, tags: ['a', 'b', 'c'] });
  });

  it('says why a text is not a tag', () => {
    expect(addTag([], '  ')).toEqual({ ok: false, problem: 'empty' });
    expect(addTag([], 'a|b')).toEqual({ ok: false, problem: 'forbidden-character' });
    expect(addTag([], 'x'.repeat(25))).toEqual({ ok: false, problem: 'too-long' });
  });
});
