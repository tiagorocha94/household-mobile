import type { MessageKey } from './i18n/index.ts';
import type { IconName } from './icons.ts';
import type { ModuleName } from './server-modules.ts';

// Which screen is showing, and what the phone's back button does on each.

export type Screen =
  | { name: 'home' }
  | { name: 'form'; id: number | null; from?: 'home' | 'movements' }
  | { name: 'movements' }
  | { name: 'recurring' }
  | { name: 'recurring-form'; id: number | null }
  | { name: 'pending-form'; id: number }
  | { name: 'graphs' }
  | { name: 'savings' }
  | { name: 'investments' }
  | { name: 'credits' }
  | { name: 'insurance' }
  | { name: 'goals' }
  | { name: 'budget' }
  | { name: 'goal'; id: number }
  | { name: 'categories' }
  | { name: 'settings' };

/**
 * True on a screen where the person may be typing. Reloading the data under it (when the app
 * comes back to the foreground, for example) would rebuild the screen and lose what was typed,
 * so such a reload waits until the screen is left.
 */
export function hasOpenForm(screen: Screen): boolean {
  return (
    screen.name === 'form' ||
    screen.name === 'recurring-form' ||
    screen.name === 'pending-form' ||
    screen.name === 'settings' ||
    screen.name === 'categories'
  );
}

/** What to do when back is pressed: close the menu, show a screen, or leave the app. */
export type BackAction =
  { kind: 'close-menu' } | { kind: 'show'; screen: Screen } | { kind: 'leave' };

/**
 * Back closes an open menu first. Otherwise, from the form (to the page it was
 * opened from), the recurring movement form (to the Recurring page), the confirm
 * form of a pending movement (to Movements), Movements,
 * Recurring, Graphs, Goals, Budget, Categories or Settings it returns to the home screen. From the home screen it leaves the app (it is only minimised, so
 * nothing is lost).
 */
export function backAction(screen: Screen, menuOpen = false): BackAction {
  if (menuOpen) return { kind: 'close-menu' };
  if (screen.name === 'home') return { kind: 'leave' };
  if (screen.name === 'form' && screen.from === 'movements') {
    return { kind: 'show', screen: { name: 'movements' } };
  }
  if (screen.name === 'goal') return { kind: 'show', screen: { name: 'goals' } };
  if (screen.name === 'recurring-form') return { kind: 'show', screen: { name: 'recurring' } };
  if (screen.name === 'pending-form') return { kind: 'show', screen: { name: 'movements' } };
  return { kind: 'show', screen: { name: 'home' } };
}

/** The most screens the back history remembers; the oldest are dropped first. */
export const HISTORY_LIMIT = 30;

/** The screens where something is typed or confirmed: they never go into the back history. */
function isFormScreen(screen: Screen): boolean {
  return (
    screen.name === 'form' || screen.name === 'recurring-form' || screen.name === 'pending-form'
  );
}

function sameScreen(a: Screen, b: Screen): boolean {
  if (a.name !== b.name) return false;
  return (a.name === 'goal' ? a.id : null) === (b.name === 'goal' ? b.id : null);
}

/**
 * The back history after going from `from` to `to`: `from` is added, unless either is a
 * form (a form returns to the page it was opened from, by itself) or it is the same screen.
 */
export function pushHistory(
  history: readonly Screen[],
  from: Screen,
  to: Screen,
): readonly Screen[] {
  if (isFormScreen(from) || isFormScreen(to) || sameScreen(from, to)) return history;
  return [...history, from].slice(-HISTORY_LIMIT);
}

/**
 * What back does, and the history after it. A form returns to the page it was opened from.
 * Any other screen returns to the screen the person came from, step by step; with no history
 * left (the app was opened straight on that page) it returns home, and from the home screen
 * it leaves the app.
 */
export function backStep(
  screen: Screen,
  menuOpen: boolean,
  history: readonly Screen[],
): { action: BackAction; history: readonly Screen[] } {
  if (menuOpen || isFormScreen(screen)) return { action: backAction(screen, menuOpen), history };
  let rest = history;
  while (rest.length > 0 && sameScreen(rest[rest.length - 1], screen)) rest = rest.slice(0, -1);
  if (rest.length > 0) {
    return { action: { kind: 'show', screen: rest[rest.length - 1] }, history: rest.slice(0, -1) };
  }
  return { action: backAction(screen), history: rest };
}

/**
 * A menu entry. `cashflow` is what is added many times a month and comes first; `accounts` and
 * `plans` pages show the household's data from the server; `app` is the app's own settings.
 */
export interface MenuItem {
  label: MessageKey;
  icon: IconName;
  screen: Screen;
  group: 'cashflow' | 'accounts' | 'plans' | 'app';
  /** The server module the page shows; absent for pages that are always there. */
  module?: ModuleName;
}

/** The icon the menu gives a page, so the page's empty state wears the same one. */
export function menuIcon(page: Screen['name']): IconName {
  const item = MENU_ITEMS.find((i) => i.screen.name === page);
  if (!item) throw new Error(`No menu entry for ${page}`);
  return item.icon;
}

/**
 * The pages the menu links to, in order: cashflow first, then the accounts and the plans, which come from the
 * server and are shown only while the phone is connected, then Settings. The form is reached from the
 * home screen only.
 */
export const MENU_ITEMS: readonly MenuItem[] = [
  { label: 'menu.overview', icon: 'house', screen: { name: 'home' }, group: 'cashflow' },
  { label: 'menu.movements', icon: 'list', screen: { name: 'movements' }, group: 'cashflow' },
  { label: 'menu.recurring', icon: 'repeat', screen: { name: 'recurring' }, group: 'cashflow' },
  { label: 'menu.graphs', icon: 'chart-column', screen: { name: 'graphs' }, group: 'cashflow' },
  { label: 'menu.categories', icon: 'tags', screen: { name: 'categories' }, group: 'cashflow' },
  {
    label: 'menu.savings',
    icon: 'vault',
    screen: { name: 'savings' },
    group: 'accounts',
    module: 'savings',
  },
  {
    label: 'menu.investments',
    icon: 'trending-up',
    screen: { name: 'investments' },
    group: 'accounts',
    module: 'investments',
  },
  {
    label: 'menu.credits',
    icon: 'landmark',
    screen: { name: 'credits' },
    group: 'accounts',
    module: 'credits',
  },
  {
    label: 'menu.insurance',
    icon: 'shield-check',
    screen: { name: 'insurance' },
    group: 'accounts',
    module: 'insurance',
  },
  {
    label: 'menu.goals',
    icon: 'target',
    screen: { name: 'goals' },
    group: 'plans',
    module: 'goals',
  },
  {
    label: 'menu.budget',
    icon: 'wallet',
    screen: { name: 'budget' },
    group: 'plans',
    module: 'cashflow',
  },
  { label: 'menu.settings', icon: 'settings', screen: { name: 'settings' }, group: 'app' },
];
