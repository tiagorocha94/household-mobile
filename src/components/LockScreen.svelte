<script lang="ts">
  import { onMount } from 'svelte';
  import { APP_NAME } from '../lib/app.ts';
  import { askUnlock } from '../lib/lock/lock.ts';
  import { t } from '../lib/i18n/index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    onunlock: () => void;
  }
  let { onunlock }: Props = $props();

  let failed = $state(false);
  let asking = $state(false);

  async function unlock() {
    if (asking) return;
    asking = true;
    failed = false;
    const ok = await askUnlock();
    asking = false;
    if (ok) onunlock();
    else failed = true;
  }

  // The phone's prompt opens by itself; the button is for trying again.
  onMount(() => {
    void unlock();
  });
</script>

<main class="locked" data-testid="lock-screen">
  <span class="badge"><Icon name="lock" size={30} color="var(--accent)" /></span>
  <h1>{t('lock.title', { app: APP_NAME })}</h1>
  <p class="muted">{t('lock.text')}</p>
  {#if failed}<p class="error" role="alert">{t('lock.failed')}</p>{/if}
  <button class="btn btn-primary" type="button" onclick={unlock} disabled={asking}>
    {failed ? t('lock.tryAgain') : t('lock.unlock')}
  </button>
</main>

<style>
  .locked {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    padding: var(--space-5);
    text-align: center;
  }
  .badge {
    display: grid;
    place-items: center;
    width: 4rem;
    height: 4rem;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  h1 {
    margin: 0;
    font-size: 1.3rem;
  }
  p {
    margin: 0;
    max-width: 24ch;
  }
</style>
