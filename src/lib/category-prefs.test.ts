import { describe, expect, it } from 'vitest';
import {
  applyPrefs,
  loadPrefs,
  parseLimitInput,
  parsePrefs,
  PREFS_KEY,
  savePrefs,
  withPref,
} from './category-prefs.ts';
import { CATEGORIES } from './categories.ts';
import { selectableCategories } from './form.ts';
import { limitRows } from './limits.ts';
import { MemoryStorage } from './storage/memory.ts';

describe('parsePrefs', () => {
  it('is empty for nothing stored and for damaged values', () => {
    expect(parsePrefs(null)).toEqual({});
    expect(parsePrefs('not json')).toEqual({});
    expect(parsePrefs('[1]')).toEqual({});
    expect(parsePrefs('"x"')).toEqual({});
  });

  it('keeps valid choices and drops invalid ones', () => {
    const json = JSON.stringify({
      Mortgage: { limitCents: 90000, enabled: false },
      Water: { limitCents: -5 },
      Health: { limitCents: 1.5 },
      Salary: { enabled: true },
      Gifts: 'x',
    });
    expect(parsePrefs(json)).toEqual({ Mortgage: { limitCents: 90000, enabled: false } });
  });
});

describe('withPref', () => {
  it('sets, clears and drops defaults', () => {
    let p = withPref({}, 'Water', { limitCents: 5000 });
    expect(p).toEqual({ Water: { limitCents: 5000 } });
    p = withPref(p, 'Water', { enabled: false });
    expect(p).toEqual({ Water: { limitCents: 5000, enabled: false } });
    p = withPref(p, 'Water', { limitCents: null });
    expect(p).toEqual({ Water: { enabled: false } });
    p = withPref(p, 'Water', { enabled: true });
    expect(p).toEqual({});
  });

  it('does not change the input', () => {
    const before = { Water: { limitCents: 5000 } };
    withPref(before, 'Water', { limitCents: null });
    expect(before).toEqual({ Water: { limitCents: 5000 } });
  });
});

describe('applyPrefs', () => {
  it('enables everything with no limit by default, keeping the fixed fields', () => {
    const all = applyPrefs(CATEGORIES, {});
    expect(all).toHaveLength(CATEGORIES.length);
    expect(all.every((c) => c.enabled === true && c.monthlyLimitCents === undefined)).toBe(true);
    expect(all.map((c) => [c.name, c.icon, c.color])).toEqual(
      CATEGORIES.map((c) => [c.name, c.icon, c.color]),
    );
  });

  it('puts switched-off categories last, each group keeping the fixed order', () => {
    const all = applyPrefs(CATEGORIES, {
      Restaurant: { enabled: false },
      Water: { enabled: false },
    });
    const names = all.map((c) => c.name);
    const fixed = CATEGORIES.map((c) => c.name);
    expect(names.slice(-2)).toEqual(['Restaurant', 'Water']);
    expect(names.slice(0, -2)).toEqual(fixed.filter((n) => n !== 'Restaurant' && n !== 'Water'));
    // The add form offers the enabled ones in that same order.
    expect(selectableCategories(all, 'expense', null).map((c) => c.name)).toEqual(
      all.filter((c) => c.direction === 'expense' && c.enabled).map((c) => c.name),
    );
  });

  it("follows this phone's order, switched-off ones still last", () => {
    const all = applyPrefs(CATEGORIES, { Water: { enabled: false } }, [
      'Water',
      'Groceries',
      'Health',
    ]);
    const expenses = all.filter((c) => c.direction === 'expense').map((c) => c.name);
    expect(expenses.slice(0, 2)).toEqual(['Groceries', 'Health']);
    expect(expenses[expenses.length - 1]).toBe('Water');
  });

  it('applies limits and switches, and ignores unknown names', () => {
    const all = applyPrefs(CATEGORIES, {
      Mortgage: { enabled: false },
      Water: { limitCents: 4000 },
      Nope: { limitCents: 1 },
    });
    expect(all.find((c) => c.name === 'Mortgage')?.enabled).toBe(false);
    expect(all.find((c) => c.name === 'Water')).toMatchObject({
      enabled: true,
      monthlyLimitCents: 4000,
    });
    expect(all).toHaveLength(CATEGORIES.length);
  });

  it('does not show the limit of a disabled category, but keeps it for when it is back on', () => {
    const prefs = { Water: { limitCents: 4000, enabled: false } };
    const rows = limitRows(applyPrefs(CATEGORIES, prefs), new Map(), 'expense');
    expect(rows).toEqual([]);
    const on = withPref(prefs, 'Water', { enabled: true });
    expect(
      limitRows(applyPrefs(CATEGORIES, on), new Map(), 'expense').map((r) => r.category),
    ).toEqual(['Water']);
  });
});

describe('income limits', () => {
  it('are ignored: only expenses have limits', () => {
    const all = applyPrefs(CATEGORIES, {
      Salary: { limitCents: 250000 },
      Water: { limitCents: 4000 },
    });
    expect(all.find((c) => c.name === 'Salary')?.monthlyLimitCents).toBeUndefined();
    expect(all.find((c) => c.name === 'Water')?.monthlyLimitCents).toBe(4000);
  });
});

describe('selectableCategories', () => {
  const cats = applyPrefs(CATEGORIES, { Mortgage: { enabled: false }, Salary: { enabled: false } });

  it('leaves out disabled categories of the type', () => {
    const names = selectableCategories(cats, 'expense', null).map((c) => c.name);
    expect(names).not.toContain('Mortgage');
    expect(names).toContain('Water');
    expect(selectableCategories(cats, 'income', null).map((c) => c.name)).not.toContain('Salary');
  });

  it("still offers a disabled category when it is the movement's own", () => {
    expect(selectableCategories(cats, 'expense', 'Mortgage').map((c) => c.name)).toContain(
      'Mortgage',
    );
  });
});

describe('parseLimitInput', () => {
  it('reads euros, and empty clears the limit', () => {
    expect(parseLimitInput('150')).toEqual({ ok: true, limitCents: 15000 });
    expect(parseLimitInput('12,50')).toEqual({ ok: true, limitCents: 1250 });
    expect(parseLimitInput('  ')).toEqual({ ok: true, limitCents: null });
  });

  it('refuses zero and invalid text', () => {
    for (const bad of ['0', 'abc', '-3', '1e3', '1,234']) {
      expect(parseLimitInput(bad).ok, bad).toBe(false);
    }
  });
});

describe('load and save', () => {
  it('round-trips through the settings', async () => {
    const storage = new MemoryStorage();
    expect(await loadPrefs(storage)).toEqual({});
    await savePrefs(storage, { Water: { limitCents: 4000, enabled: false } });
    expect(await loadPrefs(storage)).toEqual({ Water: { limitCents: 4000, enabled: false } });
    expect(await storage.getSetting(PREFS_KEY)).toContain('Water');
  });
});
