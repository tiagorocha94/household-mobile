import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../storage/memory.ts';
import { clearSyncConfig, loadSyncConfig, normalizeServerUrl, saveSyncConfig } from './config.ts';

describe('normalizeServerUrl', () => {
  it('accepts an https address and drops the trailing slash', () => {
    expect(normalizeServerUrl('https://pc.tailnet.ts.net')).toEqual({
      ok: true,
      url: 'https://pc.tailnet.ts.net',
    });
    expect(normalizeServerUrl('  https://pc.tailnet.ts.net/  ')).toEqual({
      ok: true,
      url: 'https://pc.tailnet.ts.net',
    });
  });

  it('lower-cases the host, drops the default port and keeps a path prefix', () => {
    expect(normalizeServerUrl('HTTPS://PC.Tailnet.TS.net:443/house/')).toEqual({
      ok: true,
      url: 'https://pc.tailnet.ts.net/house',
    });
    expect(normalizeServerUrl('https://pc.tailnet.ts.net:8443')).toEqual({
      ok: true,
      url: 'https://pc.tailnet.ts.net:8443',
    });
  });

  it('refuses plain http, because the token must not travel unprotected', () => {
    expect(normalizeServerUrl('http://pc.local:8080')).toEqual({ ok: false, error: 'not-https' });
  });

  it('refuses empty, malformed and decorated addresses', () => {
    expect(normalizeServerUrl('   ')).toEqual({ ok: false, error: 'empty' });
    for (const bad of [
      'pc.tailnet.ts.net',
      'ftp://pc',
      'https://',
      'https://user:pw@pc',
      'https://pc/?a=1',
      'https://pc/#x',
    ]) {
      expect(normalizeServerUrl(bad), bad).toMatchObject({ ok: false });
    }
  });
});

describe('sync settings', () => {
  it('is not configured until enrolled', async () => {
    expect(await loadSyncConfig(new MemoryStorage())).toBeNull();
  });

  it('keeps what an enrolment gave', async () => {
    const s = new MemoryStorage();
    await saveSyncConfig(s, { server: 'https://pc.ts.net', token: 'secret' });
    expect(await loadSyncConfig(s)).toEqual({
      server: 'https://pc.ts.net',
      token: 'secret',
    });
  });

  it('forgets the server and the token when disconnected, and keeps the queue', async () => {
    const s = new MemoryStorage();
    await s.addMovement({ date: '2026-03-10', category: 'dining', amountCents: 1, note: null });
    await saveSyncConfig(s, { server: 'https://pc.ts.net', token: 'secret' });
    await clearSyncConfig(s);
    expect(await loadSyncConfig(s)).toBeNull();
    expect(await s.countOperations()).toEqual({ pending: 1, attention: 0 });
  });
});
