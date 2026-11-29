import { describe, expect, it } from 'vitest';
import { suggestNotes } from './note-suggest.ts';

const notes = ['Weekly shop', 'Weekend market', 'Fruit for the weekend', 'Café', 'Lidl'];

describe('suggestNotes', () => {
  it('suggests nothing before the second character', () => {
    expect(suggestNotes(notes, '')).toEqual([]);
    expect(suggestNotes(notes, 'w')).toEqual([]);
    expect(suggestNotes(notes, ' w ')).toEqual([]);
  });

  it('suggests the notes that start with it first, then the ones that contain it, keeping the order', () => {
    expect(suggestNotes(notes, 'we')).toEqual([
      'Weekly shop',
      'Weekend market',
      'Fruit for the weekend',
    ]);
    expect(suggestNotes(notes, 'end')).toEqual(['Weekend market', 'Fruit for the weekend']);
  });

  it('ignores case and accents', () => {
    expect(suggestNotes(notes, 'CAFE')).toEqual([]);
    expect(suggestNotes(notes, 'caf')).toEqual(['Café']);
    expect(suggestNotes(['cafe da manhã'], 'CAFÉ')).toEqual(['cafe da manhã']);
  });

  it('does not suggest what is already typed in full', () => {
    expect(suggestNotes(notes, 'lidl')).toEqual([]);
    expect(suggestNotes(notes, 'Weekly shop')).toEqual([]);
    expect(suggestNotes(notes, 'weekly sho')).toEqual(['Weekly shop']);
  });

  it('shows at most the limit', () => {
    const many = Array.from({ length: 20 }, (_, i) => `Shop ${i}`);
    expect(suggestNotes(many, 'sh')).toHaveLength(5);
    expect(suggestNotes(many, 'sh', 2)).toEqual(['Shop 0', 'Shop 1']);
  });

  it('suggests nothing when nothing matches', () => {
    expect(suggestNotes(notes, 'zz')).toEqual([]);
    expect(suggestNotes([], 'we')).toEqual([]);
  });
});
