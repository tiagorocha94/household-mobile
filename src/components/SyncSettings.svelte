<script lang="ts">
  import { errorMessage } from '../lib/errors.ts';
  import { t } from '../lib/i18n/index.ts';
  import type { Storage } from '../lib/storage/index.ts';
  import { loadSyncConfig, type SyncConfig } from '../lib/sync/config.ts';
  import type { SyncStatus } from '../lib/sync/engine.ts';
  import { configuredServer } from '../lib/sync/server.ts';
  import type { Sync } from '../lib/sync/start.ts';
  import { connectErrorText, describeStatus } from '../lib/sync/view.ts';

  interface Props {
    storage: Storage;
    /** The running sync, or null when it could not start. */
    sync: Sync | null;
    /** The connected person's name, kept on the phone, so it shows even offline. */
    person: string | null;
    /** Called when the phone connects (with the server's username) or disconnects (null). */
    onconnection: (username: string | null) => void;
  }
  let { storage, sync, person, onconnection }: Props = $props();

  let config = $state<SyncConfig | null>(null);
  let loaded = $state(false);
  let status = $state<SyncStatus | null>(null);
  let firstReason = $state<string | null>(null);

  // Set when the app is built: the field below is then not shown.
  const fixedServer = configuredServer();
  let server = $state(fixedServer ?? '');
  let code = $state('');
  let connecting = $state(false);
  let error = $state('');
  let confirming = $state(false);

  $effect(() => {
    if (!sync) return;
    let stale = false;
    status = sync.engine.status();
    const off = sync.subscribe((next) => (status = next));
    loadSyncConfig(storage)
      .then((c) => {
        if (stale) return;
        config = c;
        if (c && !fixedServer) server = c.server;
        loaded = true;
        onconnection(c ? '' : null);
      })
      .catch((e) => {
        if (!stale) {
          error = errorMessage(e);
          loaded = true;
        }
      });
    return () => {
      stale = true;
      off();
    };
  });

  // The oldest refusal's reason, shown next to the count.
  $effect(() => {
    if ((status?.attention ?? 0) === 0) {
      firstReason = null;
      return;
    }
    let stale = false;
    storage
      .listAttentionOperations()
      .then((ops) => {
        if (!stale) firstReason = ops[0]?.reason ?? null;
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  });

  const revoked = $derived(status?.phase === 'revoked');
  const showForm = $derived(loaded && (config === null || revoked));
  const text = $derived(config && status ? describeStatus(status, firstReason) : null);
  const busy = $derived(status?.phase === 'syncing');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!sync) return;
    error = '';
    connecting = true;
    try {
      const result = await sync.connect(server, code);
      if (result.ok) {
        config = await loadSyncConfig(storage);
        if (!fixedServer) server = result.server;
        code = '';
        onconnection(result.username);
      } else {
        error = connectErrorText(result);
      }
    } catch (e) {
      error = errorMessage(e);
    } finally {
      connecting = false;
    }
  }

  async function syncNow() {
    if (!sync) return;
    error = '';
    try {
      await sync.engine.run();
    } catch (e) {
      error = errorMessage(e);
    }
  }

  async function disconnect() {
    if (!sync) return;
    confirming = false;
    error = '';
    try {
      await sync.disconnect();
      config = null;
      code = '';
      onconnection(null);
    } catch (e) {
      error = errorMessage(e);
    }
  }
</script>

<section aria-labelledby="sync-title">
  <h2 id="sync-title">{t('sync.title')}</h2>

  {#if !sync}
    <p class="muted help">{t('sync.unavailable')}</p>
  {:else if loaded}
    {#if config && text && status}
      <p class="muted help">
        {fixedServer
          ? t('sync.connectedHousehold')
          : t('sync.connectedTo', { server: config.server })}
      </p>
      <p
        class="headline"
        class:in={text.tone === 'ok'}
        class:warn={text.tone === 'warn'}
        role="status"
        aria-live="polite"
      >
        {text.headline}
      </p>
      {#if text.detail}<p class="muted help">{text.detail}</p>{/if}
      {#if person}<p class="muted help">{t('sync.connectedAs', { name: person })}</p>{/if}
      <p class="muted help">{text.lastSync}</p>
      {#if text.attention}<p class="warn help" role="alert">{text.attention}</p>{/if}

      {#if !revoked}
        <p class="actions">
          <button class="btn btn-primary" type="button" onclick={syncNow} disabled={busy}
            >{t('sync.syncNow')}</button
          >
          {#if !confirming}
            <button class="btn" type="button" onclick={() => (confirming = true)}
              >{t('sync.disconnect')}</button
            >
          {/if}
        </p>
        {#if confirming}
          <div class="confirm" role="group" aria-label={t('sync.disconnect')}>
            <p class="help">{t('sync.disconnectConfirm')}</p>
            <button class="btn btn-danger" type="button" onclick={disconnect}
              >{t('sync.disconnectYes')}</button
            >
            <button class="btn" type="button" onclick={() => (confirming = false)}
              >{t('sync.cancel')}</button
            >
          </div>
        {/if}
      {/if}
    {:else}
      <p class="muted help">{t('sync.intro')}</p>
    {/if}

    {#if showForm}
      <form onsubmit={submit} novalidate>
        {#if !fixedServer}
          <label for="sync-server">{t('sync.server')}</label>
          <input
            id="sync-server"
            bind:value={server}
            inputmode="url"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            placeholder="https://pc.tailnet.ts.net"
          />
          <p class="muted help">{t('sync.serverHelp')}</p>
        {/if}
        <label for="sync-code">{t('sync.code')}</label>
        <input
          id="sync-code"
          bind:value={code}
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          placeholder="K7QD2-M9XWP"
        />
        <p class="muted help">{t('sync.codeHelp')}</p>
        <p>
          <button class="btn btn-primary" type="submit" disabled={connecting}
            >{connecting ? t('sync.connecting') : t('sync.connect')}</button
          >
        </p>
      </form>
    {/if}

    {#if error}<p class="error" role="alert">{error}</p>{/if}
  {/if}
</section>

<style>
  section {
    margin-top: var(--space-5);
  }
  .help {
    font-size: 0.85rem;
  }
  .headline {
    margin: var(--space-2) 0 var(--space-1);
    font-weight: 600;
  }
  .warn {
    color: var(--out);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .confirm {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--rule);
    border-radius: 0.6rem;
  }
  .confirm .help {
    flex-basis: 100%;
    margin: 0;
  }
</style>
