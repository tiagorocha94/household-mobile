// Keeps the home-screen widgets up to date with the app: what changed in the app is sent to the
// widgets, which cannot read anything themselves. App.svelte only says what to follow.
import type { AccentChoice } from './accent.ts';
import type { UnsentEffect } from './account-balance.ts';
import type { BalanceSnapshot } from './balance-load.ts';
import type { Locale } from './i18n/index.ts';
import {
  createWidgetGoalsSync,
  createWidgetTotalsSync,
  syncWidgetAccount,
  syncWidgetAppearance,
} from './native-sync.ts';
import type { Storage } from './storage/index.ts';
import type { ThemeChoice } from './theme.ts';

/** What the widgets follow. Each is a function, so the effects see the current value. */
export interface WidgetInputs {
  /** The open storage; null while the app is still starting. */
  storage: () => Storage | null;
  accent: () => AccentChoice;
  locale: () => Locale;
  theme: () => ThemeChoice;
  hideAmounts: () => boolean;
  /** Changes when the app came back to the foreground or something was saved. */
  refresh: () => number;
  /** The connected person; connecting or disconnecting changes what the Goals widgets may show. */
  person: () => string | null;
  balance: () => BalanceSnapshot | null;
  unsent: () => UnsentEffect;
}

export interface WidgetSync {
  /** Sends the goals to the Goals widget again, for after the Goals page changed something. */
  resyncGoals: () => void;
}

/** Must be called while a component is starting, because it sets up effects. */
export function createWidgetSync(inputs: WidgetInputs): WidgetSync {
  const syncTotals = createWidgetTotalsSync();
  const syncGoals = createWidgetGoalsSync();

  $effect(() => {
    if (inputs.storage()) {
      syncWidgetAppearance({
        accent: inputs.accent(),
        locale: inputs.locale(),
        theme: inputs.theme(),
      });
    }
  });
  $effect(() => {
    const storage = inputs.storage();
    if (!storage) return;
    const hidden = inputs.hideAmounts();
    void inputs.locale();
    void inputs.refresh();
    void inputs.person();
    void syncTotals(storage, hidden);
    void syncGoals(storage, hidden);
  });
  // The "In my account" widget follows the figure the top bar shows, and the hide setting.
  $effect(() => {
    if (!inputs.storage()) return;
    void inputs.locale();
    void syncWidgetAccount(
      inputs.balance(),
      inputs.unsent(),
      inputs.hideAmounts(),
      Boolean(inputs.person()),
    );
  });

  return {
    resyncGoals() {
      const storage = inputs.storage();
      if (storage) void syncGoals(storage, inputs.hideAmounts());
    },
  };
}
