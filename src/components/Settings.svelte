<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import { Capacitor } from '@capacitor/core';
  import type { Snippet } from 'svelte';
  import { detectLocale, systemLanguages, LANGUAGE_NAMES } from '../lib/i18n/index.ts';
  import type { LanguageChoice } from '../lib/i18n/preference.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import { APP_VERSION } from '../lib/version.ts';
  import { resolveTheme, systemPrefersDark, type ThemeChoice } from '../lib/theme.ts';
  import { ACCENT_CHOICES, type AccentChoice } from '../lib/accent.ts';
  import type { Sync } from '../lib/sync/start.ts';
  import ScreenHeader from './ScreenHeader.svelte';
  import SyncSettings from './SyncSettings.svelte';
  import Switch from './Switch.svelte';
  import { lockAvailable } from '../lib/lock/lock.ts';

  interface Props {
    /** The stored language choice. */
    language: LanguageChoice;
    onlanguage: (choice: LanguageChoice) => void;
    /** The stored theme choice. */
    theme: ThemeChoice;
    ontheme: (choice: ThemeChoice) => void;
    /** The stored accent colour. */
    accent: AccentChoice;
    onaccent: (choice: AccentChoice) => void;
    hideAmounts: boolean;
    onhideamounts: (hide: boolean) => void;
    simplified: boolean;
    onsimplified: (simplified: boolean) => void;
    notificationsEnabled: boolean;
    onnotificationschange: (enabled: boolean) => Promise<boolean>;
    lockEnabled: boolean;
    /** Turns the lock on or off; false when the phone did not confirm turning it on. */
    onlockchange: (enabled: boolean) => Promise<boolean>;
    menu: Snippet;
    storage: Storage;
    /** The running sync, or null when it could not start. */
    sync: Sync | null;
    /** The connected person's name, or null. */
    person: string | null;
    /** Called when connecting (the server's username) or disconnecting (null). */
    onperson: (name: string | null) => void;
    onback: () => void;
  }
  let {
    storage,
    sync,
    person,
    language,
    onlanguage,
    theme,
    ontheme,
    accent,
    onaccent,
    hideAmounts,
    onhideamounts,
    simplified,
    onsimplified,
    notificationsEnabled,
    onnotificationschange,
    lockEnabled,
    onlockchange,
    onperson,
    onback,
    menu,
  }: Props = $props();

  const ACCENT_LABELS = {
    green: 'settings.accentGreen',
    blue: 'settings.accentBlue',
    purple: 'settings.accentPurple',
    pink: 'settings.accentPink',
  } as const;
  let notificationChoice = $state(false);
  let notificationMessage = $state('');

  $effect(() => {
    notificationChoice = notificationsEnabled;
  });

  let lockChoice = $state(false);
  let lockMessage = $state('');
  // Null until the phone says whether it has a screen lock to ask for.
  let lockIsAvailable = $state<boolean | null>(null);

  $effect(() => {
    lockChoice = lockEnabled;
  });
  $effect(() => {
    let stale = false;
    void lockAvailable().then((ok) => {
      if (!stale) lockIsAvailable = ok;
    });
    return () => {
      stale = true;
    };
  });

  async function changeLock(enabled: boolean) {
    lockMessage = '';
    try {
      const saved = await onlockchange(enabled);
      lockChoice = saved ? enabled : lockEnabled;
      if (!saved) lockMessage = t('settings.lockFailed');
    } catch (error) {
      console.error('Could not update the lock setting.', error);
      lockChoice = lockEnabled;
      lockMessage = t('settings.lockFailed');
    }
  }

  async function changeNotifications(enabled: boolean) {
    notificationMessage = '';
    try {
      const saved = await onnotificationschange(enabled);
      notificationChoice = saved ? enabled : notificationsEnabled;
      if (!saved) notificationMessage = t('settings.notificationsPermissionDenied');
    } catch (error) {
      console.error('Could not update notification settings.', error);
      notificationChoice = notificationsEnabled;
      notificationMessage = t('settings.notificationsError');
    }
  }

  function connection(username: string | null) {
    // An empty name means "connected, name unchanged" (the screen just opened).
    if (username !== '') onperson(username);
  }
</script>

<main class="screen">
  <ScreenHeader title={t('menu.settings')} {onback} {menu} />

  <SyncSettings {storage} {sync} {person} onconnection={connection} />

  <h2>{t('settings.language')}</h2>
  <label class="sr-only" for="language">{t('settings.language')}</label>
  <select
    id="language"
    value={language}
    onchange={(e) => onlanguage(e.currentTarget.value as LanguageChoice)}
  >
    <option value="system">
      {t('settings.languageSystem', { language: LANGUAGE_NAMES[detectLocale(systemLanguages())] })}
    </option>
    <option value="en">{LANGUAGE_NAMES.en}</option>
    <option value="pt">{LANGUAGE_NAMES.pt}</option>
  </select>
  <p class="muted help">{t('settings.languageHelp')}</p>

  <h2>{t('settings.theme')}</h2>
  <label class="sr-only" for="theme">{t('settings.theme')}</label>
  <select id="theme" value={theme} onchange={(e) => ontheme(e.currentTarget.value as ThemeChoice)}>
    <option value="system">
      {t('settings.themeSystem', {
        theme: t(
          resolveTheme('system', systemPrefersDark()) === 'dark'
            ? 'settings.themeDark'
            : 'settings.themeLight',
        ),
      })}
    </option>
    <option value="light">{t('settings.themeLight')}</option>
    <option value="dark">{t('settings.themeDark')}</option>
  </select>
  <p class="muted help">{t('settings.themeHelp')}</p>

  <Switch
    id="hide-amounts"
    checked={hideAmounts}
    label={t('settings.hideAmounts')}
    help={t('settings.hideAmountsHelp')}
    onchange={onhideamounts}
  />

  <Switch
    id="simplified-view"
    checked={simplified}
    label={t('settings.simplified')}
    help={t('settings.simplifiedHelp')}
    onchange={onsimplified}
  />

  {#if Capacitor.isNativePlatform()}
    <h2>{t('settings.security')}</h2>
    <Switch
      id="lock-enabled"
      bind:checked={lockChoice}
      label={t('settings.lock')}
      help={t('settings.lockHelp')}
      disabled={lockIsAvailable === false && !lockEnabled}
      onchange={changeLock}
    />
    {#if lockIsAvailable === false && !lockEnabled}
      <p class="muted help" role="status">{t('settings.lockUnavailable')}</p>
    {/if}
    {#if lockMessage}
      <p class="muted help" role="status">{lockMessage}</p>
    {/if}
    <h2>{t('settings.notifications')}</h2>
    <Switch
      id="notifications-enabled"
      bind:checked={notificationChoice}
      label={t('settings.notificationsEnabled')}
      help={t('settings.notificationsHelp')}
      onchange={changeNotifications}
    />
    {#if notificationMessage}
      <p class="muted help" role="status">{notificationMessage}</p>
    {/if}
  {/if}

  <h2 id="accent-title">{t('settings.accent')}</h2>
  <div class="swatches" role="radiogroup" aria-labelledby="accent-title">
    {#each ACCENT_CHOICES as choice (choice)}
      <label class="swatch" data-accent={choice}>
        <input
          type="radio"
          name="accent"
          value={choice}
          checked={accent === choice}
          onchange={() => onaccent(choice)}
        />
        <span class="dot"></span>
        <span class="name">{t(ACCENT_LABELS[choice])}</span>
      </label>
    {/each}
  </div>
  <p class="muted help">{t('settings.accentHelp')}</p>

  <h2>{t('settings.about')}</h2>
  <p class="muted help">{t('settings.version', { version: APP_VERSION })}</p>
</main>

<style>
  .help {
    font-size: 0.85rem;
  }
  h2 {
    margin-top: var(--space-5);
  }
  select {
    width: 100%;
    min-height: 2.75rem;
    padding: var(--space-2) var(--space-3);
    font: inherit;
    color: var(--ink);
    background: var(--bg);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }
  .swatch {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    min-width: 3.5rem;
    margin: 0;
    color: var(--ink);
  }
  .swatch input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .dot {
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    background: var(--accent);
    border: 3px solid var(--bg);
    box-shadow: 0 0 0 1px var(--rule);
  }
  .swatch input:checked + .dot {
    box-shadow: 0 0 0 3px var(--accent);
  }
  .swatch input:focus-visible + .dot {
    outline: 2px solid var(--ink);
    outline-offset: 3px;
  }
  .name {
    font-size: 0.85rem;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
