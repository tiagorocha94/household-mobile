import { describe, expect, it } from 'vitest';
import {
  filterByTags,
  filterChoices,
  filterRows,
  onlyRecurring,
  MOVEMENT_SORTS,
  rowTotals,
  selectedCount,
  setCategories,
  sortMovementRows,
  tagChoices,
  toggleCategory,
  toolsShown,
  visibleRows,
} from './movement-filter.ts';

describe('rowTotals', () => {
  it('counts the rows and adds up money in and money out apart', () => {
    expect(
      rowTotals([
        { direction: 'income', amountCents: 240000 },
        { direction: 'expense', amountCents: 9600 },
        { direction: 'expense', amountCents: 3100 },
      ]),
    ).toEqual({ count: 3, incomeCents: 240000, expenseCents: 12700 });
  });

  it('is all zero for no rows', () => {
    expect(rowTotals([])).toEqual({ count: 0, incomeCents: 0, expenseCents: 0 });
  });
});

const row = (id: number, date: string, amountCents: number, category = 'Groceries') => ({
  id,
  date,
  amountCents,
  category,
});

describe('filterRows', () => {
  const rows = [
    row(1, '2026-03-01', 100, 'Salary'),
    row(2, '2026-03-02', 50),
    row(3, '2026-03-03', 70, 'Water'),
  ];

  it('keeps the rows of the chosen categories, across both types', () => {
    expect(filterRows(rows, ['Salary', 'Groceries']).map((r) => r.id)).toEqual([1, 2]);
  });

  it('lists everything when nothing is chosen', () => {
    expect(filterRows(rows, [])).toHaveLength(3);
  });

  it('is empty when the chosen category has no rows', () => {
    expect(filterRows(rows, ['Health'])).toEqual([]);
  });
});

describe('sortMovementRows', () => {
  const rows = [
    row(1, '2026-03-05', 4000),
    row(2, '2026-03-22', 3500),
    row(3, '2026-03-05', 2500),
    row(4, '2026-03-01', 4000),
  ];
  const ids = (sort: Parameters<typeof sortMovementRows>[1]) =>
    sortMovementRows(rows, sort).map((r) => r.id);

  it('has the default first', () => {
    expect(MOVEMENT_SORTS[0]).toBe('date-desc');
  });

  it('sorts by date, the one saved last first within a day', () => {
    expect(ids('date-desc')).toEqual([2, 3, 1, 4]);
    expect(ids('date-asc')).toEqual([4, 3, 1, 2]);
  });

  it('sorts by amount, newer first on equal amounts', () => {
    expect(ids('amount-desc')).toEqual([1, 4, 2, 3]);
    expect(ids('amount-asc')).toEqual([3, 2, 1, 4]);
  });

  it('leaves the input alone', () => {
    const before = rows.map((r) => r.id);
    sortMovementRows(rows, 'amount-asc');
    expect(rows.map((r) => r.id)).toEqual(before);
  });
});

describe('selecting categories', () => {
  it('toggles one in and out', () => {
    expect(toggleCategory(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleCategory(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('selects or clears a whole list and keeps the other choices', () => {
    expect(setCategories(['inc'], ['x', 'y'], true)).toEqual(['inc', 'x', 'y']);
    expect(setCategories(['inc', 'x'], ['x', 'y'], true)).toEqual(['inc', 'x', 'y']);
    expect(setCategories(['inc', 'x', 'y'], ['x', 'y'], false)).toEqual(['inc']);
  });
});

describe('filterChoices', () => {
  const categories = [
    { name: 'A', direction: 'expense' as const, enabled: true },
    { name: 'B', direction: 'expense' as const, enabled: false },
    { name: 'C', direction: 'income' as const, enabled: true },
    { name: 'D', direction: 'expense' as const, enabled: true },
  ];

  it('offers the switched-on categories of a type, in the given order', () => {
    expect(filterChoices(categories, 'expense', []).map((c) => c.name)).toEqual(['A', 'D']);
    expect(filterChoices(categories, 'income', []).map((c) => c.name)).toEqual(['C']);
  });

  it('still offers a switched-off category that is selected', () => {
    expect(filterChoices(categories, 'expense', ['B']).map((c) => c.name)).toEqual(['A', 'B', 'D']);
  });

  it('counts how many of the choices are selected', () => {
    const choices = filterChoices(categories, 'expense', []);
    expect(selectedCount(choices, ['A', 'C'])).toBe(1);
  });
});

describe('onlyRecurring', () => {
  const rows = [
    { id: 1, recurring: true },
    { id: 2, recurring: false },
    { id: 3, recurring: true },
  ];

  it('keeps the movements made by a recurring movement', () => {
    expect(onlyRecurring(rows, true).map((r) => r.id)).toEqual([1, 3]);
  });

  it('lists everything when off, without changing the input', () => {
    expect(onlyRecurring(rows, false)).toEqual(rows);
    expect(onlyRecurring(rows, false)).not.toBe(rows);
  });
});

describe('visibleRows', () => {
  const rows = [
    {
      id: 1,
      date: '2026-03-01',
      amountCents: 500,
      category: 'A',
      recurring: false,
      tags: [] as string[],
    },
    { id: 2, date: '2026-03-02', amountCents: 100, category: 'B', recurring: true, tags: ['kids'] },
    {
      id: 3,
      date: '2026-03-03',
      amountCents: 900,
      category: 'A',
      recurring: true,
      tags: ['holiday', 'kids'],
    },
  ];

  it('lists everything, newest first, when nothing is chosen', () => {
    const view = { selected: [], recurringOnly: false, sort: 'date-desc' as const };
    expect(visibleRows(rows, view).map((r) => r.id)).toEqual([3, 2, 1]);
  });

  it('applies the categories, the recurring filter and the order together', () => {
    const view = { selected: ['A'], recurringOnly: true, sort: 'amount-asc' as const };
    expect(visibleRows(rows, view).map((r) => r.id)).toEqual([3]);
    const both = { selected: ['A', 'B'], recurringOnly: false, sort: 'amount-asc' as const };
    expect(visibleRows(rows, both).map((r) => r.id)).toEqual([2, 1, 3]);
  });
});

describe('toolsShown', () => {
  const plain = {
    simplified: false,
    selected: [],
    recurringOnly: false,
    sort: 'date-desc' as const,
  };

  it('always shows them in the normal view', () => {
    expect(toolsShown(plain)).toBe(true);
  });

  it('hides them in the simplified view until one is on', () => {
    const simple = { ...plain, simplified: true };
    expect(toolsShown(simple)).toBe(false);
    expect(toolsShown({ ...simple, selected: ['A'] })).toBe(true);
    expect(toolsShown({ ...simple, recurringOnly: true })).toBe(true);
    expect(toolsShown({ ...simple, sort: 'amount-desc' })).toBe(true);
  });
});

describe('filterByTags', () => {
  const rows = [
    { id: 1, tags: [] as string[] },
    { id: 2, tags: ['kids'] },
    { id: 3, tags: ['holiday', 'kids'] },
    { id: 4, tags: ['car'] },
  ];

  it('lists everything when no tag is chosen', () => {
    expect(filterByTags(rows, []).map((r) => r.id)).toEqual([1, 2, 3, 4]);
  });

  it('lists the rows that have any of the chosen tags, each once', () => {
    expect(filterByTags(rows, ['kids']).map((r) => r.id)).toEqual([2, 3]);
    expect(filterByTags(rows, ['holiday', 'kids']).map((r) => r.id)).toEqual([2, 3]);
    expect(filterByTags(rows, ['car', 'holiday']).map((r) => r.id)).toEqual([3, 4]);
  });

  it('never lists a row without tags once a tag is chosen', () => {
    expect(filterByTags(rows, ['nothing']).map((r) => r.id)).toEqual([]);
  });
});

describe('tags in the movements view', () => {
  const rows = [
    {
      id: 1,
      date: '2026-03-01',
      amountCents: 500,
      category: 'A',
      recurring: false,
      tags: ['kids'],
    },
    {
      id: 2,
      date: '2026-03-02',
      amountCents: 100,
      category: 'B',
      recurring: false,
      tags: ['kids'],
    },
    {
      id: 3,
      date: '2026-03-03',
      amountCents: 900,
      category: 'A',
      recurring: false,
      tags: [] as string[],
    },
  ];

  it('needs the category and the tag to match together', () => {
    const view = {
      selected: ['A'],
      tags: ['kids'],
      recurringOnly: false,
      sort: 'date-desc' as const,
    };
    expect(visibleRows(rows, view).map((r) => r.id)).toEqual([1]);
  });

  it('shows the tools of a simplified view while a tag is chosen, so it can be undone', () => {
    const base = {
      simplified: true,
      selected: [],
      recurringOnly: false,
      sort: 'date-desc' as const,
    };
    expect(toolsShown(base)).toBe(false);
    expect(toolsShown({ ...base, tags: ['kids'] })).toBe(true);
  });

  it('offers the tags used, and a chosen one that is no longer used', () => {
    expect(tagChoices(['kids', 'car'], ['gone', 'car'])).toEqual(['kids', 'car', 'gone']);
  });
});
