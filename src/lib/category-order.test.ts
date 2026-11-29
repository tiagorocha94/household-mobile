import { describe, expect, it } from 'vitest';
import {
  dropIndex,
  loadOrder,
  moveItem,
  parseOrder,
  saveOrder,
  sortByOrder,
  withGroupOrder,
} from './category-order.ts';
import { MemoryStorage } from './storage/memory.ts';

const named = (...names: string[]) => names.map((name) => ({ name }));

describe('parseOrder', () => {
  it('reads a list of names and drops repeats', () => {
    expect(parseOrder('["a","b","a"]')).toEqual(['a', 'b']);
  });

  it('ignores anything that is not a list of names', () => {
    expect(parseOrder(null)).toEqual([]);
    expect(parseOrder('not json')).toEqual([]);
    expect(parseOrder('{"a":1}')).toEqual([]);
    expect(parseOrder('["a",3,null,"b"]')).toEqual(['a', 'b']);
  });
});

describe('sortByOrder', () => {
  it('keeps the fixed order without a stored one', () => {
    expect(sortByOrder(named('a', 'b', 'c'), []).map((c) => c.name)).toEqual(['a', 'b', 'c']);
  });

  it('puts the listed names first, in the stored order, and the rest after in fixed order', () => {
    expect(sortByOrder(named('a', 'b', 'c', 'd'), ['c', 'a']).map((c) => c.name)).toEqual([
      'c',
      'a',
      'b',
      'd',
    ]);
  });

  it('ignores stored names that no longer exist', () => {
    expect(sortByOrder(named('a', 'b'), ['gone', 'b']).map((c) => c.name)).toEqual(['b', 'a']);
  });
});

describe('moveItem', () => {
  it('moves an item to a place, earlier or later', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('returns a copy when nothing moves or an index is out of range', () => {
    const list = ['a', 'b'];
    expect(moveItem(list, 1, 1)).toEqual(list);
    expect(moveItem(list, 1, 1)).not.toBe(list);
    expect(moveItem(list, 5, 0)).toEqual(list);
    expect(moveItem(list, 0, -1)).toEqual(list);
  });
});

describe('withGroupOrder', () => {
  it('rearranges one group in the places it held, leaving the others alone', () => {
    // e1, e2, e3 are expenses and i1, i2 incomes, interleaved on purpose.
    const all = ['e1', 'i1', 'e2', 'e3', 'i2'];
    expect(withGroupOrder(all, ['e3', 'e1', 'e2'])).toEqual(['e3', 'i1', 'e1', 'e2', 'i2']);
  });
});

describe('dropIndex', () => {
  it('counts the other rows whose middle is above the pointer', () => {
    const middles = [20, 60, 100];
    expect(dropIndex(5, middles)).toBe(0);
    expect(dropIndex(70, middles)).toBe(2);
    expect(dropIndex(500, middles)).toBe(3);
    expect(dropIndex(5, [])).toBe(0);
  });
});

describe('storing the order', () => {
  it('round-trips, and is empty before anything is saved', async () => {
    const storage = new MemoryStorage();
    expect(await loadOrder(storage)).toEqual([]);
    await saveOrder(storage, ['b', 'a']);
    expect(await loadOrder(storage)).toEqual(['b', 'a']);
  });
});
