import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '../i18n/index.ts';
import type { SyncStatus } from './engine.ts';
import { connectErrorText, describeStatus, problemText } from './view.ts';

afterEach(() => setLocale('en'));

const base: SyncStatus = {
  phase: 'idle',
  pending: 0,
  attention: 0,
  lastSyncAt: null,
  problem: null,
};

describe('describeStatus', () => {
  it('says everything is sent when nothing waits', () => {
    const text = describeStatus({ ...base, lastSyncAt: Date.UTC(2026, 9, 29, 18, 5) }, null);
    expect(text.headline).toBe('Everything is sent.');
    expect(text.tone).toBe('ok');
    expect(text.lastSync).toMatch(/^Last sync: .*2026/);
    expect(text.attention).toBeNull();
  });

  it('counts what waits, and says nothing was synced yet', () => {
    const text = describeStatus({ ...base, pending: 3 }, null);
    expect(text.headline).toBe('3 waiting to be sent.');
    expect(text.lastSync).toBe('Not synced yet.');
  });

  it('shows how many are left while sending', () => {
    const text = describeStatus({ ...base, phase: 'syncing', pending: 120 }, null);
    expect(text.headline).toBe('Sending… 120 left.');
    expect(text.tone).toBe('busy');
  });

  it('says why it is waiting and that nothing is retried by itself', () => {
    const text = describeStatus(
      {
        ...base,
        phase: 'waiting',
        pending: 2,
        problem: { kind: 'network' },
      },
      null,
    );
    expect(text.headline).toBe('The server cannot be reached.');
    expect(text.detail).toBe('2 waiting to be sent. Press "Sync now" when it is back.');
    expect(text.tone).toBe('warn');
  });

  it('asks to connect again when the device was revoked', () => {
    const text = describeStatus(
      { ...base, phase: 'revoked', problem: { kind: 'unauthorized' } },
      null,
    );
    expect(text.headline).toContain('Connect again with a new code');
  });

  it('names both protocol versions when they differ', () => {
    const text = describeStatus(
      { ...base, phase: 'incompatible', problem: { kind: 'incompatible', serverSyncApi: 2 } },
      null,
    );
    expect(text.headline).toContain('version 2');
    expect(text.headline).toContain('uses 1');
  });

  it('reports what the server refused, with its reason', () => {
    const text = describeStatus({ ...base, attention: 2 }, 'unknown category');
    expect(text.attention).toBe('2 not accepted by the server. First reason: unknown category');
  });

  it('writes in Portuguese when the language is Portuguese', () => {
    setLocale('pt');
    expect(describeStatus(base, null).headline).toBe('Tudo foi enviado.');
  });
});

describe('problemText and connectErrorText', () => {
  it('have words for every failure', () => {
    for (const problem of [
      { kind: 'network' },
      { kind: 'timeout' },
      { kind: 'unauthorized' },
      { kind: 'rate-limited', retryAfterMs: null },
      { kind: 'server-error', status: 503 },
      { kind: 'refused', status: 400 },
      { kind: 'bad-answer' },
      { kind: 'incompatible', serverSyncApi: null },
    ] as const) {
      expect(problemText(problem).length, problem.kind).toBeGreaterThan(5);
    }
    expect(problemText({ kind: 'server-error', status: 503 })).toContain('503');
  });

  it('words each way connecting can fail, and the codes are not shown as keys', () => {
    for (const error of [
      'server-empty',
      'server-invalid',
      'server-not-https',
      'code-empty',
      'invalid-code',
      'person-invalid',
      'incompatible',
      'network',
      'timeout',
      'rate-limited',
      'server-error',
      'refused',
      'bad-answer',
    ] as const) {
      const text = connectErrorText({ ok: false, error, status: 500 });
      expect(text.length, error).toBeGreaterThan(5);
      expect(text, error).not.toMatch(/^sync\./);
    }
  });
});
