import { afterEach, describe, expect, it } from 'vitest';
import { MENU_ITEMS } from './navigation.ts';
import {
  MODULE_NAMES,
  moduleRuns,
  parseServerModules,
  runs,
  serverModules,
  setServerModules,
} from './server-modules.ts';

afterEach(() => setServerModules(null));

describe('parseServerModules', () => {
  it('reads the modules the server lists, in the app order', () => {
    expect(parseServerModules({ version: 'v1', modules: ['goals', 'cashflow'] })).toEqual([
      'cashflow',
      'goals',
    ]);
  });

  it('keeps an empty list: no module runs', () => {
    expect(parseServerModules({ modules: [] })).toEqual([]);
  });

  it('ignores names it does not know', () => {
    expect(parseServerModules({ modules: ['cashflow', 'poker'] })).toEqual(['cashflow']);
  });

  it('is null when the server says nothing about modules, as an older server does', () => {
    for (const body of [{ version: 'v0.1.0', syncApi: 1 }, { modules: 'all' }, null, 'x', 4]) {
      expect(parseServerModules(body), JSON.stringify(body)).toBeNull();
    }
  });
});

describe('runs', () => {
  it('counts everything as running until the server has said', () => {
    for (const name of MODULE_NAMES) expect(runs(null, name)).toBe(true);
  });

  it('follows the list once the server has said', () => {
    expect(runs(['cashflow'], 'cashflow')).toBe(true);
    expect(runs(['cashflow'], 'savings')).toBe(false);
  });

  it('never hides what belongs to no module', () => {
    expect(runs([], undefined)).toBe(true);
  });
});

describe('the modules as last known', () => {
  it('start unknown, so everything runs', () => {
    expect(serverModules()).toBeNull();
    expect(moduleRuns('goals')).toBe(true);
  });

  it('change when the app is told', () => {
    setServerModules(['cashflow', 'goals']);
    expect(moduleRuns('goals')).toBe(true);
    expect(moduleRuns('credits')).toBe(false);
  });
});

describe('the menu', () => {
  it('gives every page of a module a module the app knows', () => {
    for (const item of MENU_ITEMS) {
      if (item.module !== undefined) expect(MODULE_NAMES).toContain(item.module);
    }
  });

  it('shows only cashflow and the pages that are always there when only cashflow runs', () => {
    const shown = MENU_ITEMS.filter((i) => runs(['cashflow'], i.module)).map((i) => i.screen.name);
    expect(shown).toEqual([
      'home',
      'movements',
      'recurring',
      'graphs',
      'categories',
      'budget',
      'settings',
    ]);
  });
});
