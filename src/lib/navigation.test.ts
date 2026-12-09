import { describe, expect, it } from 'vitest';
import {
  backAction,
  backStep,
  hasOpenForm,
  HISTORY_LIMIT,
  MENU_ITEMS,
  menuIcon,
  pushHistory,
  type Screen,
} from './navigation.ts';

describe('backAction', () => {
  it('returns to the home screen from the add form', () => {
    expect(backAction({ name: 'form', id: null })).toEqual({
      kind: 'show',
      screen: { name: 'home' },
    });
  });

  it('returns to the home screen from the edit form, Categories and Settings', () => {
    expect(backAction({ name: 'form', id: 7 })).toEqual({
      kind: 'show',
      screen: { name: 'home' },
    });
    expect(backAction({ name: 'graphs' })).toEqual({
      kind: 'show',
      screen: { name: 'home' },
    });
    expect(backAction({ name: 'categories' })).toEqual({
      kind: 'show',
      screen: { name: 'home' },
    });
    expect(backAction({ name: 'settings' })).toEqual({
      kind: 'show',
      screen: { name: 'home' },
    });
  });

  it('returns to the Movements page from a form opened there', () => {
    expect(backAction({ name: 'form', id: 3, from: 'movements' })).toEqual({
      kind: 'show',
      screen: { name: 'movements' },
    });
    expect(backAction({ name: 'movements' })).toEqual({
      kind: 'show',
      screen: { name: 'home' },
    });
  });

  it('returns to the Goals page from a goal', () => {
    expect(backAction({ name: 'goal', id: 3 })).toEqual({
      kind: 'show',
      screen: { name: 'goals' },
    });
  });

  it('returns to the Recurring page from the recurring movement form, and home from there', () => {
    expect(backAction({ name: 'recurring-form', id: null })).toEqual({
      kind: 'show',
      screen: { name: 'recurring' },
    });
    expect(backAction({ name: 'recurring-form', id: 2 })).toEqual({
      kind: 'show',
      screen: { name: 'recurring' },
    });
    expect(backAction({ name: 'recurring' })).toEqual({
      kind: 'show',
      screen: { name: 'home' },
    });
  });

  it('goes back from the confirm form of a pending movement to Movements', () => {
    expect(backAction({ name: 'pending-form', id: 4 })).toEqual({
      kind: 'show',
      screen: { name: 'movements' },
    });
  });

  it('leaves the app from the home screen', () => {
    expect(backAction({ name: 'home' })).toEqual({ kind: 'leave' });
  });

  it('closes an open menu before anything else', () => {
    expect(backAction({ name: 'home' }, true)).toEqual({ kind: 'close-menu' });
    expect(backAction({ name: 'settings' }, true)).toEqual({ kind: 'close-menu' });
  });
});

describe('MENU_ITEMS', () => {
  it('links to every page once each', () => {
    expect(MENU_ITEMS.map((i) => i.screen.name)).toEqual([
      'home',
      'movements',
      'recurring',
      'graphs',
      'categories',
      'savings',
      'investments',
      'credits',
      'insurance',
      'goals',
      'budget',
      'settings',
    ]);
  });

  it('puts cashflow first, then the accounts and the plans from the server, then Settings', () => {
    expect(MENU_ITEMS.filter((i) => i.group === 'accounts').map((i) => i.screen.name)).toEqual([
      'savings',
      'investments',
      'credits',
      'insurance',
    ]);
    expect(MENU_ITEMS.filter((i) => i.group === 'plans').map((i) => i.screen.name)).toEqual([
      'goals',
      'budget',
    ]);
    expect(MENU_ITEMS[0]?.group).toBe('cashflow');
    expect(MENU_ITEMS.map((i) => i.group)).toEqual([
      ...Array<string>(5).fill('cashflow'),
      ...Array<string>(4).fill('accounts'),
      'plans',
      'plans',
      'app',
    ]);
  });
});

describe('hasOpenForm', () => {
  it('is true where the person may be typing', () => {
    for (const screen of [
      { name: 'form', id: null },
      { name: 'recurring-form', id: 3 },
      { name: 'pending-form', id: 4 },
      { name: 'settings' },
      { name: 'categories' },
    ] as Screen[]) {
      expect(hasOpenForm(screen)).toBe(true);
    }
  });

  it('is false on the pages that only show data', () => {
    for (const screen of [
      { name: 'home' },
      { name: 'movements' },
      { name: 'goals' },
      { name: 'budget' },
      { name: 'graphs' },
    ] as Screen[]) {
      expect(hasOpenForm(screen)).toBe(false);
    }
  });
});

describe('menuIcon', () => {
  it('is the icon the menu shows for the page', () => {
    expect(menuIcon('goals')).toBe('target');
    expect(menuIcon('movements')).toBe('list');
    expect(menuIcon('credits')).toBe('landmark');
    expect(menuIcon('savings')).toBe('vault');
    expect(menuIcon('budget')).toBe('wallet');
  });

  it('has an icon for every page that the menu links to', () => {
    for (const item of MENU_ITEMS) expect(menuIcon(item.screen.name)).toBe(item.icon);
  });
});

describe('back history', () => {
  const home: Screen = { name: 'home' };
  const movements: Screen = { name: 'movements' };
  const goals: Screen = { name: 'goals' };

  it('goes back along the path taken through the menu, step by step', () => {
    let history: readonly Screen[] = [];
    history = pushHistory(history, home, movements);
    history = pushHistory(history, movements, goals);
    history = pushHistory(history, goals, home);

    let step = backStep(home, false, history);
    expect(step.action).toEqual({ kind: 'show', screen: goals });
    step = backStep(goals, false, step.history);
    expect(step.action).toEqual({ kind: 'show', screen: movements });
    step = backStep(movements, false, step.history);
    expect(step.action).toEqual({ kind: 'show', screen: home });
    step = backStep(home, false, step.history);
    expect(step.action).toEqual({ kind: 'leave' });
  });

  it('leaves the app from the home screen with an empty history', () => {
    expect(backStep(home, false, []).action).toEqual({ kind: 'leave' });
  });

  it('returns home from a page opened without a history, and from a goal to Goals', () => {
    expect(backStep(movements, false, []).action).toEqual({ kind: 'show', screen: home });
    expect(backStep({ name: 'goal', id: 2 }, false, []).action).toEqual({
      kind: 'show',
      screen: goals,
    });
  });

  it('closes the menu first and leaves the history alone', () => {
    const history = [home];
    expect(backStep(movements, true, history)).toEqual({
      action: { kind: 'close-menu' },
      history,
    });
  });

  it('does not remember forms: they return to the page they were opened from', () => {
    const history = pushHistory([], home, movements);
    expect(pushHistory(history, movements, { name: 'form', id: null, from: 'movements' })).toBe(
      history,
    );
    expect(pushHistory(history, { name: 'form', id: 3, from: 'movements' }, movements)).toBe(
      history,
    );
    expect(backStep({ name: 'form', id: 3, from: 'movements' }, false, history)).toEqual({
      action: { kind: 'show', screen: movements },
      history,
    });
  });

  it('does not add the page already showing, and skips it if it is on top', () => {
    expect(pushHistory([home], movements, movements)).toEqual([home]);
    expect(backStep(movements, false, [home, movements]).action).toEqual({
      kind: 'show',
      screen: home,
    });
  });

  it('tells goals apart by id', () => {
    const one: Screen = { name: 'goal', id: 1 };
    const two: Screen = { name: 'goal', id: 2 };
    expect(pushHistory([], one, two)).toEqual([one]);
  });

  it('keeps at most HISTORY_LIMIT screens, dropping the oldest', () => {
    let history: readonly Screen[] = [];
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      history = pushHistory(history, { name: 'goal', id: i }, { name: 'goal', id: i + 1 });
    }
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history[0]).toEqual({ name: 'goal', id: 5 });
  });
});
