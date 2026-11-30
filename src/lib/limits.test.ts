import { describe, expect, it } from 'vitest';
import type { Category } from './categories.ts';
import { limitMarker, limitRows, limitStatus } from './limits.ts';

describe('limitStatus', () => {
  it('is under the limit', () => {
    expect(limitStatus(2500, 10000)).toEqual({ exceeded: false, overCents: 0, fill: 0.25 });
  });

  it('treats reaching the limit exactly as not exceeding it', () => {
    expect(limitStatus(10000, 10000)).toEqual({ exceeded: false, overCents: 0, fill: 1 });
  });

  it('is exceeded by one cent over, with the bar capped at full', () => {
    expect(limitStatus(10001, 10000)).toEqual({ exceeded: true, overCents: 1, fill: 1 });
    expect(limitStatus(25000, 10000)).toEqual({ exceeded: true, overCents: 15000, fill: 1 });
  });

  it('has an empty bar when nothing is used', () => {
    expect(limitStatus(0, 10000)).toEqual({ exceeded: false, overCents: 0, fill: 0 });
  });

  it('refuses a limit that is not positive', () => {
    expect(() => limitStatus(1, 0)).toThrow();
    expect(() => limitStatus(1, -5)).toThrow();
    expect(() => limitStatus(1, 1.5)).toThrow();
  });
});

describe('limitMarker', () => {
  it('is null while the limit is not exceeded, reaching it included', () => {
    expect(limitMarker(0, 10000)).toBeNull();
    expect(limitMarker(9999, 10000)).toBeNull();
    expect(limitMarker(10000, 10000)).toBeNull();
  });

  it('puts the limit near the end for a small excess and near the start for a big one', () => {
    expect(limitMarker(12500, 10000)).toBeCloseTo(0.8);
    expect(limitMarker(40000, 10000)).toBeCloseTo(0.25);
  });

  it('refuses a limit that is not positive', () => {
    expect(() => limitMarker(100, 0)).toThrow('limit must be positive');
  });
});

describe('limitRows', () => {
  const categories: Category[] = [
    {
      name: 'dining',
      direction: 'expense',
      icon: 'utensils',
      color: '#D55E00',
      monthlyLimitCents: 15000,
    },
    { name: 'rent', direction: 'expense', icon: 'house', color: '#E69F00' },
    {
      name: 'transport',
      direction: 'expense',
      icon: 'car-front',
      color: '#56B4E9',
      monthlyLimitCents: 8000,
    },
    {
      name: 'salary',
      direction: 'income',
      icon: 'briefcase',
      color: '#009E73',
      monthlyLimitCents: 300000,
    },
  ];

  it('has a row for each category of the direction with a limit, in list order', () => {
    const rows = limitRows(categories, new Map([['transport', 9000]]), 'expense');
    expect(rows.map((r) => r.category)).toEqual(['dining', 'transport']);
  });

  it('includes categories with nothing spent yet', () => {
    const [dining] = limitRows(categories, new Map(), 'expense');
    expect(dining).toMatchObject({ usedCents: 0, limitCents: 15000, exceeded: false, fill: 0 });
  });

  it('marks only the exceeded ones', () => {
    const rows = limitRows(
      categories,
      new Map([
        ['dining', 4000],
        ['transport', 9000],
      ]),
      'expense',
    );
    expect(rows.map((r) => [r.category, r.exceeded, r.overCents])).toEqual([
      ['dining', false, 0],
      ['transport', true, 1000],
    ]);
  });

  it('keeps the icon and colour of the category', () => {
    const [dining] = limitRows(categories, new Map(), 'expense');
    expect(dining).toMatchObject({ icon: 'utensils', color: '#D55E00' });
  });

  it('is per direction', () => {
    expect(limitRows(categories, new Map(), 'income').map((r) => r.category)).toEqual(['salary']);
  });

  it('is empty when no category has a limit', () => {
    expect(limitRows([categories[1]], new Map(), 'expense')).toEqual([]);
  });
});
