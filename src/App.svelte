<script lang="ts">
  import { deferDeletes, type DeferredDeletes, type DeletionState } from './lib/deferred-delete.ts';
  import { parseAppLink } from './lib/app-link.ts';
  import { errorMessage } from './lib/errors.ts';
  import { getLocale, setLocale, systemLanguages, t, type Locale } from './lib/i18n/index.ts';
  import Categories from './components/Categories.svelte';
  import Graphs from './components/Graphs.svelte';
  import PendingForm from './components/PendingForm.svelte';
  import Movements from './components/Movements.svelte';
  import Recurring from './components/Recurring.svelte';
  import RecurringForm from './components/RecurringForm.svelte';
  import GoalDetail from './components/GoalDetail.svelte';
  import Budget from './components/Budget.svelte';
  import AccountsPage from './components/AccountsPage.svelte';
  import Goals from './components/Goals.svelte';
  import Menu from './components/Menu.svelte';
  import { moduleRuns, setServerModules, type ServerModules } from './lib/server-modules.ts';
  import { createTransport } from './lib/sync/client.ts';
  import { loadServerModules, refreshServerModules } from './lib/sync/modules.ts';
  import Home from './components/Home.svelte';
  import MovementForm from './components/MovementForm.svelte';
  import Settings from './components/Settings.svelte';
  import UndoBar from './components/UndoBar.svelte';
  import { App as CapacitorApp } from '@capacitor/app';
  import { Capacitor } from '@capacitor/core';
  import { applyPrefs, type CategoryPrefs } from './lib/category-prefs.ts';
  import { CATEGORIES } from './lib/categories.ts';
  import { resolveLocale, saveChoice, type LanguageChoice } from './lib/i18n/preference.ts';
  import { currentMonth } from './lib/date.ts';
  import {
    applyTheme,
    saveTheme,
    systemPrefersDark,
    watchSystemTheme,
    type ThemeChoice,
  } from './lib/theme.ts';
  import { applyAccent, saveAccent, type AccentChoice } from './lib/accent.ts';
  import {
    notifyAutomaticMovements,
    syncMonthEndNotification,
    syncPendingNotifications,
    syncWidgetAppearance,
  } from './lib/native-sync.ts';
  import { createAccountState } from './lib/account-state.svelte.ts';
  import { createWidgetSync } from './lib/widget-sync.svelte.ts';
  import { CashflowNotifications } from './lib/notifications/bridge.ts';
  import type { ReminderTarget } from './lib/notifications/detail-reminders.ts';
  import type { PendingNotificationTarget } from './lib/notifications/pending-link.ts';
  import { saveNotificationsEnabled } from './lib/notifications/preferences.ts';
  import { askUnlock, saveLockEnabled, startsLocked } from './lib/lock/lock.ts';
  import LockScreen from './components/LockScreen.svelte';
  import { saveHideAmounts } from './lib/privacy.ts';
  import { saveSimplified } from './lib/simplified.ts';
  import { createRecurringRunner } from './lib/recurring-run.ts';
  import { summarizePending } from './lib/pending-notice.ts';
  import { summarizeAdded } from './lib/recurring-notice.ts';
  import { backStep, hasOpenForm, pushHistory, type Screen } from './lib/navigation.ts';
  import ExitHint from './components/ExitHint.svelte';
  import { loadPreferences } from './lib/preferences.ts';
  import { loadPerson } from './lib/session.ts';
  import { openStorage, type Storage } from './lib/storage/index.ts';
  import { defaultForegroundSource, startSync, type Sync } from './lib/sync/start.ts';
  import type { Direction, Movement, Pending } from './lib/types.ts';
  import type { MovementSort } from './lib/movement-filter.ts';

  type Boot =
    { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; storage: Storage };

  let boot = $state<Boot>({ kind: 'loading' });
  // The running sync; null until the app is ready or when it could not start.
  let syncHandle = $state.raw<Sync | null>(null);
  let person = $state<string | null>(null);
  // The modules the household server runs, as last said; null until it has said (everything shows).
  let modules = $state<ServerModules>(null);
  let screen = $state<Screen>({ name: 'home' });
  // The screens the person came from, so back returns along the same path.
  let history = $state<readonly Screen[]>([]);
  // True for two seconds after back is pressed with nothing left to go back to.
  let exitHint = $state(false);
  let exitTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingWidgetDirection = $state<Direction | null>(null);
  let pendingWidgetGoals = $state(false);
  let pendingNotificationTarget = $state<PendingNotificationTarget | null>(null);
  let automaticNotificationDate = $state<string | null>(null);
  let reminderTarget = $state<ReminderTarget | null>(null);
  let month = $state(currentMonth());
  let tab = $state<Direction>('expense');
  let menuOpen = $state(false);
  // The categories the Movements page lists; set when one is tapped on the home screen.
  let movementsCategories = $state<string[]>([]);
  let movementsTags = $state<string[]>([]);
  let movementsSort = $state<MovementSort>('date-desc');
  let movementsRecurringOnly = $state(false);
  let language = $state<LanguageChoice>('system');
  let locale = $state<Locale>(getLocale());
  let theme = $state<ThemeChoice>('system');
  let accent = $state<AccentChoice>('green');
  let hideAmounts = $state(false);
  // Shows less on each page (docs/design/cashflow.md, "Simplified view").
  let simplified = $state(false);
  // Hide amounts hides by default; the eye on Overview shows the amounts again until the app is
  // left, locked or closed. It lives only here, in memory, so a new start hides everything again.
  let revealed = $state(false);
  $effect(() => {
    if (!hideAmounts) revealed = false;
  });
  let notificationsEnabled = $state(false);
  let lockEnabled = $state(false);
  // Set when the app opens from closed with the lock on; nothing is shown until it is unlocked.
  let locked = $state(false);
  // The texts are not reactive: changing the language shows the screen again.
  let shown = $state(0);
  // Recurring movements: what was created since the notice was last dismissed,
  // and the screens' reload after a run that happens while a form is open.
  let runner = $state.raw<(() => Promise<Movement[]>) | null>(null);
  let added = $state.raw<Movement[]>([]);
  let refresh = $state(0);
  // A deleted movement waits a few seconds, hidden, so it can be undone (see deferred-delete.ts).
  let deletion = $state<DeletionState>(null);
  let deferred: DeferredDeletes | null = null;
  function undoDelete() {
    deferred?.undo();
    refresh += 1;
  }
  let refreshPending = $state(false);
  // The person's own account balance and what still waits to be sent (see account-state.ts).
  const account = createAccountState({
    storage: () => (boot.kind === 'ready' ? boot.storage : null),
    person: () => person,
    refresh: () => refresh,
    sync: () => syncHandle,
  });
  const addedSummary = $derived(summarizeAdded(added, CATEGORIES));
  // Movements waiting to be confirmed (recurring movements that ask first). The
  // notice on the overview can be dismissed until more of them arrive.
  let pending = $state.raw<Pending[]>([]);
  let pendingDismissed = $state(0);
  const pendingSummary = $derived(
    pending.length > pendingDismissed ? summarizePending(pending) : null,
  );
  async function reloadPending() {
    if (boot.kind !== 'ready') return;
    try {
      pending = await boot.storage.listPending();
      if (pending.length === 0) pendingDismissed = 0;
    } catch {
      // The notice is a convenience: failing to read it never stops the app.
    }
  }

  function applyLanguage(choice: LanguageChoice) {
    language = choice;
    locale = resolveLocale(choice, systemLanguages());
    setLocale(locale);
    shown += 1;
  }
  async function chooseLanguage(choice: LanguageChoice) {
    if (boot.kind !== 'ready') return;
    await saveChoice(boot.storage, choice);
    applyLanguage(choice);
  }
  async function chooseTheme(choice: ThemeChoice) {
    if (boot.kind !== 'ready') return;
    await saveTheme(boot.storage, choice);
    theme = choice;
  }
  async function chooseAccent(choice: AccentChoice) {
    if (boot.kind !== 'ready') return;
    await saveAccent(boot.storage, choice);
    accent = choice;
  }
  async function chooseHideAmounts(hide: boolean) {
    if (boot.kind !== 'ready') return;
    await saveHideAmounts(boot.storage, hide);
    hideAmounts = hide;
  }
  async function chooseSimplified(value: boolean) {
    if (boot.kind !== 'ready') return;
    await saveSimplified(boot.storage, value);
    simplified = value;
  }
  async function chooseNotificationsEnabled(enabled: boolean): Promise<boolean> {
    if (boot.kind !== 'ready') return false;
    if (enabled) {
      const permission = await CashflowNotifications.requestPermission();
      if (!permission.granted) return false;
    }
    await saveNotificationsEnabled(boot.storage, enabled);
    notificationsEnabled = enabled;
    return true;
  }
  // Turning the lock on asks the phone's screen lock once, to prove it works.
  async function chooseLockEnabled(enabled: boolean): Promise<boolean> {
    if (boot.kind !== 'ready') return false;
    if (enabled && !(await askUnlock())) return false;
    await saveLockEnabled(boot.storage, enabled);
    lockEnabled = enabled;
    return true;
  }
  $effect(() => applyAccent(accent));
  // The theme follows the choice, and the phone when the choice is "system".
  $effect(() => {
    const choice = theme;
    const apply = () =>
      applyTheme(choice === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : choice);
    apply();
    if (choice !== 'system') return;
    return watchSystemTheme(apply);
  });

  $effect(() => {
    if (boot.kind === 'ready') syncMonthEndNotification(notificationsEnabled);
    void locale; // the texts change with the language
  });
  $effect(() => {
    if (boot.kind === 'ready') void syncPendingNotifications(boot.storage, notificationsEnabled);
  });
  const widgets = createWidgetSync({
    storage: () => (boot.kind === 'ready' ? boot.storage : null),
    accent: () => accent,
    locale: () => locale,
    theme: () => theme,
    hideAmounts: () => hideAmounts,
    refresh: () => refresh,
    person: () => person,
    balance: () => account.balance,
    unsent: () => account.unsent,
  });
  let prefs = $state<CategoryPrefs>({});
  let order = $state<string[]>([]);
  const categories = $derived(applyPrefs(CATEGORIES, prefs, order));

  // Choosing the page already showing only closes the menu, except that Movements
  // then lists everything again.
  function resetMovements() {
    movementsCategories = [];
    movementsTags = [];
    movementsSort = 'date-desc';
    movementsRecurringOnly = false;
  }
  function fromMenu(next: Screen) {
    if (next.name !== screen.name) go(next);
    else if (next.name === 'movements') resetMovements();
  }
  // Leaving a form is when a reload held back for it can happen.
  function leaving(next: Screen) {
    if (hasOpenForm(screen) && next.name !== screen.name && refreshPending) {
      refreshPending = false;
      refresh += 1;
    }
    // The notice is about the overview: it goes when the overview is left.
    if (screen.name === 'home' && next.name !== 'home') added = [];
  }
  function go(next: Screen) {
    menuOpen = false;
    leaving(next);
    if (next.name !== 'form') resetMovements();
    history = pushHistory(history, screen, next);
    screen = next;
    void reloadPending();
    if (boot.kind === 'ready') void syncPendingNotifications(boot.storage, notificationsEnabled);
  }
  // Back from a form returns to the page it was opened from; from any other page, to the page
  // the person came from (home when there is none).
  function back() {
    menuOpen = false;
    if (screen.name !== 'form') resetMovements();
    const step = backStep(screen, false, history);
    history = step.history;
    const next: Screen = step.action.kind === 'show' ? step.action.screen : { name: 'home' };
    leaving(next);
    screen = next;
    void reloadPending();
    if (boot.kind === 'ready') void syncPendingNotifications(boot.storage, notificationsEnabled);
  }
  function viewAdded() {
    const summary = addedSummary;
    if (!summary) return;
    month = summary.month;
    go({ name: 'movements' });
    // The notice is about recurring movements, so the list opens on those.
    movementsRecurringOnly = true;
  }

  $effect(() => {
    const direction = pendingWidgetDirection;
    if (boot.kind !== 'ready' || direction === null) return;
    pendingWidgetDirection = null;
    tab = direction;
    go({ name: 'form', id: null, from: 'home' });
  });

  $effect(() => {
    if (boot.kind !== 'ready' || !pendingWidgetGoals) return;
    pendingWidgetGoals = false;
    // Goals come from the server; a phone that is not connected just opens the app.
    if (person !== null && moduleRuns('goals')) go({ name: 'goals' });
  });

  $effect(() => {
    const target = pendingNotificationTarget;
    if (boot.kind !== 'ready' || target === null) return;
    pendingNotificationTarget = null;
    const item = pending.find(
      (candidate) =>
        candidate.recurringId === target.recurringId && candidate.dueDate === target.dueDate,
    );
    if (item) go({ name: 'pending-form', id: item.id });
    else go({ name: 'movements' });
  });

  $effect(() => {
    const target = reminderTarget;
    if (boot.kind !== 'ready' || target === null) return;
    reminderTarget = null;
    if (target.kind === 'details') {
      month = target.month;
      go({ name: 'movements' });
    } else {
      go({ name: 'form', id: target.movementId, from: 'movements' });
    }
  });

  $effect(() => {
    const date = automaticNotificationDate;
    if (boot.kind !== 'ready' || date === null) return;
    automaticNotificationDate = null;
    month = date.slice(0, 7);
    go({ name: 'movements' });
    movementsRecurringOnly = true;
  });

  $effect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handleUrl = (url: string) => {
      const link = parseAppLink(url);
      if (link.kind === 'pending') pendingNotificationTarget = link.target;
      else if (link.kind === 'automatic') automaticNotificationDate = link.date;
      else if (link.kind === 'reminder') reminderTarget = link.target;
      else if (link.kind === 'widget') {
        if (link.direction !== null) pendingWidgetDirection = link.direction;
        if (link.goals) pendingWidgetGoals = true;
      }
    };
    const handle = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      handleUrl(url);
    });
    void CapacitorApp.getLaunchUrl().then(
      (launch) => {
        if (launch?.url) handleUrl(launch.url);
      },
      (error: unknown) => {
        console.error('Could not read the app launch URL.', error);
      },
    );
    return () => {
      void handle.then((h) => h.remove());
    };
  });

  $effect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        syncWidgetAppearance({ accent, locale, theme });
        syncMonthEndNotification(notificationsEnabled);
        if (boot.kind === 'ready')
          void syncPendingNotifications(boot.storage, notificationsEnabled);
        // An open form is not reloaded under the person's hands: that would clear what was typed.
        if (hasOpenForm(screen)) refreshPending = true;
        else refresh += 1;
      } else {
        revealed = false;
        // Leaving the app: a delete waiting for its Undo is done now, not lost or left half-way.
        void deferred?.flush();
      }
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  });
  // The same in a browser, when the page is hidden or closed.
  $effect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden') {
        revealed = false;
        void deferred?.flush();
      }
    };
    const flushNow = () => void deferred?.flush();
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flushNow);
    };
  });

  // Nothing left to go back to: the first press only says so, a second one within two
  // seconds leaves the app (it is only minimised, so nothing is lost).
  function leaveApp() {
    clearTimeout(exitTimer);
    if (exitHint) {
      exitHint = false;
      void CapacitorApp.minimizeApp();
      return;
    }
    exitHint = true;
    exitTimer = setTimeout(() => (exitHint = false), 2000);
  }

  // The phone's back button. Capacitor only reports it to the app when a
  // listener is registered, and then the app decides what it does.
  $effect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener('backButton', () => {
      const { action } = backStep(screen, menuOpen, history);
      if (action.kind === 'close-menu') menuOpen = false;
      else if (action.kind === 'show') back();
      else leaveApp();
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  });

  // Asks the server which modules it runs whenever the phone starts connected or gets connected.
  $effect(() => {
    if (boot.kind !== 'ready') return;
    if (person === null) {
      modules = null;
      return;
    }
    const storage = boot.storage;
    let stale = false;
    void refreshServerModules(storage, createTransport()).then((answer) => {
      if (stale || !answer) return;
      modules = answer.modules;
      // The Goals widgets read the goals kept on the phone, which this may have just dropped.
      widgets.resyncGoals();
    });
    return () => {
      stale = true;
    };
  });

  $effect(() => {
    let stale = false;
    let sync: Sync | null = null;
    (async () => {
      try {
        const opened = await openStorage();
        const name = await loadPerson(opened);
        if (stale) return;
        // What the server said last time, so the menu is right before it answers (or offline).
        const kept = await loadServerModules(opened).catch(() => null);
        setServerModules(kept);
        modules = kept;
        const preferences = await loadPreferences(opened);
        if (stale) return;
        // Syncing is optional and must never stop the app from opening: if it
        // cannot start, the app works as it did before it existed.
        let storage = opened;
        try {
          sync = await startSync(opened);
          storage = sync.storage;
        } catch {
          sync = null;
        }
        if (stale) {
          sync?.stop();
          return;
        }
        // Create what is due now, through the storage that tells sync about it.
        // This must never stop the app from opening.
        const run = createRecurringRunner(storage);
        let created: Movement[] = [];
        try {
          created = await run();
        } catch {
          created = [];
        }
        if (stale) {
          sync?.stop();
          return;
        }
        runner = run;
        added = created;
        try {
          pending = await opened.listPending();
        } catch {
          pending = [];
        }
        person = name;
        prefs = preferences.categoryPrefs;
        order = preferences.categoryOrder;
        if (preferences.language !== 'system') applyLanguage(preferences.language);
        theme = preferences.theme;
        accent = preferences.accent;
        hideAmounts = preferences.hideAmounts;
        simplified = preferences.simplified;
        notificationsEnabled = preferences.notificationsEnabled;
        lockEnabled = preferences.lockEnabled;
        locked = await startsLocked(preferences.lockEnabled);
        syncHandle = sync;
        deferred = deferDeletes(storage, (state) => {
          deletion = state;
          // A delete that failed leaves the movement in place: show it again.
          if (state?.kind === 'failed') refresh += 1;
        });
        boot = { kind: 'ready', storage: deferred.storage };
        void notifyAutomaticMovements(created, notificationsEnabled);
      } catch (e) {
        if (!stale) boot = { kind: 'error', message: errorMessage(e) };
      }
    })();
    return () => {
      stale = true;
      void deferred?.flush();
      sync?.stop();
    };
  });

  // Back in the foreground: create what became due while the app was away.
  $effect(() => {
    const run = runner;
    if (!run) return;
    return defaultForegroundSource(() => {
      run().then(
        (created) => {
          void reloadPending();
          if (boot.kind === 'ready')
            void syncPendingNotifications(boot.storage, notificationsEnabled);
          if (created.length === 0) return;
          void notifyAutomaticMovements(created, notificationsEnabled);
          added = [...added, ...created];
          // An open form is not reloaded under the person's hands.
          if (hasOpenForm(screen)) refreshPending = true;
          else refresh += 1;
        },
        () => {},
      );
    });
  });

  function saved(savedMonth: string, direction: Direction) {
    month = savedMonth;
    tab = direction;
    refresh += 1;
    back();
  }
</script>

{#snippet menu()}
  <Menu
    current={screen.name}
    open={menuOpen}
    onopen={() => (menuOpen = true)}
    onclose={() => (menuOpen = false)}
    onnavigate={fromMenu}
    connected={person !== null}
    {modules}
  />
{/snippet}

{#key `${shown}:${refresh}`}
  {#if boot.kind === 'loading'}
    <main class="screen"><p class="muted">{t('app.opening')}</p></main>
  {:else if boot.kind === 'ready' && locked}
    <LockScreen onunlock={() => (locked = false)} />
  {:else if boot.kind === 'error'}
    <main class="screen">
      <h1>Cashflow</h1>
      <p class="error" role="alert">{t('app.storageError', { message: boot.message })}</p>
    </main>
  {:else if screen.name === 'form'}
    <MovementForm
      storage={boot.storage}
      balanceCents={account.now}
      balanceMonth={currentMonth()}
      {hideAmounts}
      {person}
      id={screen.id}
      direction={tab}
      category={screen.from === 'movements' && movementsCategories.length === 1
        ? movementsCategories[0]
        : null}
      {categories}
      ondone={saved}
      onback={back}
      onviewrecurring={(id) => go({ name: 'recurring-form', id })}
      onviewmovement={(id) =>
        go({ name: 'form', id, from: screen.name === 'form' ? screen.from : undefined })}
    />
  {:else if screen.name === 'pending-form'}
    <PendingForm
      storage={boot.storage}
      id={screen.id}
      {categories}
      ondone={(m) => {
        if (m) month = m;
        refresh += 1;
        go({ name: 'movements' });
      }}
      onback={back}
    />
  {:else if screen.name === 'movements'}
    <Movements
      connected={person !== null}
      storage={boot.storage}
      {simplified}
      {month}
      {categories}
      selected={movementsCategories}
      onselect={(c) => (movementsCategories = c)}
      tags={movementsTags}
      ontags={(tags) => (movementsTags = tags)}
      recurringOnly={movementsRecurringOnly}
      onrecurringonly={(on) => (movementsRecurringOnly = on)}
      sort={movementsSort}
      onsort={(s) => (movementsSort = s)}
      onmonth={(m) => (month = m)}
      onadd={(d) => {
        tab = d;
        go({ name: 'form', id: null, from: 'movements' });
      }}
      onedit={(id) => go({ name: 'form', id, from: 'movements' })}
      {pending}
      onconfirm={(id) => go({ name: 'pending-form', id })}
      onback={back}
      {menu}
    />
  {:else if screen.name === 'recurring'}
    <Recurring
      storage={boot.storage}
      {categories}
      onadd={() => go({ name: 'recurring-form', id: null })}
      onedit={(id) => go({ name: 'recurring-form', id })}
      onback={back}
      {menu}
    />
  {:else if screen.name === 'recurring-form'}
    <RecurringForm
      storage={boot.storage}
      id={screen.id}
      {person}
      {categories}
      ondone={() => go({ name: 'recurring' })}
      onback={back}
    />
  {:else if screen.name === 'graphs'}
    <Graphs
      storage={boot.storage}
      {month}
      {categories}
      onback={back}
      onopenmonth={(m) => {
        month = m;
        go({ name: 'home' });
      }}
      {menu}
    />
  {:else if screen.name === 'goals'}
    <Goals
      storage={boot.storage}
      {simplified}
      onsaved={widgets.resyncGoals}
      onback={back}
      onopen={(id) => go({ name: 'goal', id })}
      {menu}
    />
  {:else if screen.name === 'savings' || screen.name === 'investments' || screen.name === 'credits' || screen.name === 'insurance'}
    <AccountsPage storage={boot.storage} kind={screen.name} {person} onback={back} {menu} />
  {:else if screen.name === 'budget'}
    <Budget storage={boot.storage} {simplified} onback={back} {menu} />
  {:else if screen.name === 'goal'}
    <GoalDetail storage={boot.storage} id={screen.id} onback={back} />
  {:else if screen.name === 'categories'}
    <Categories
      storage={boot.storage}
      {categories}
      {prefs}
      onprefs={(p) => (prefs = p)}
      onorder={(o) => (order = o)}
      onback={back}
      {menu}
    />
  {:else if screen.name === 'settings'}
    <Settings
      storage={boot.storage}
      sync={syncHandle}
      {person}
      {language}
      onlanguage={chooseLanguage}
      {theme}
      ontheme={chooseTheme}
      {accent}
      onaccent={chooseAccent}
      {hideAmounts}
      onhideamounts={chooseHideAmounts}
      {simplified}
      onsimplified={chooseSimplified}
      {notificationsEnabled}
      onnotificationschange={chooseNotificationsEnabled}
      {lockEnabled}
      onlockchange={chooseLockEnabled}
      onperson={(name) => (person = name)}
      onback={back}
      {menu}
    />
  {:else}
    <Home
      storage={boot.storage}
      {person}
      {month}
      {tab}
      onmonth={(m) => (month = m)}
      ontab={(t) => (tab = t)}
      onadd={(d) => {
        tab = d;
        go({ name: 'form', id: null, from: 'home' });
      }}
      onmovements={() => go({ name: 'movements' })}
      oncategory={(c) => {
        go({ name: 'movements' });
        movementsCategories = [c];
        movementsTags = [];
      }}
      {categories}
      hideAmounts={hideAmounts && !revealed}
      canReveal={hideAmounts}
      {revealed}
      ontogglereveal={() => (revealed = !revealed)}
      {simplified}
      account={account.balance}
      unsent={account.unsent}
      added={addedSummary}
      onviewadded={viewAdded}
      pending={pendingSummary}
      onreviewpending={() => go({ name: 'movements' })}
      oncredits={() => go({ name: 'credits' })}
      ondismisspending={() => (pendingDismissed = pending.length)}
      ondismissadded={() => (added = [])}
      {menu}
    />
  {/if}
{/key}

{#if exitHint}
  <ExitHint />
{/if}

{#if deletion}
  <UndoBar {deletion} onundo={undoDelete} ondismiss={() => deferred?.dismiss()} />
{/if}
