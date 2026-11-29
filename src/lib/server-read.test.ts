import { describe, expect, it } from 'vitest';
import {
  createServerRead,
  failureMessage,
  type ReadAnswer,
  type ServerReadState,
} from './server-read.ts';
import { MemoryStorage } from './storage/memory.ts';
import { saveSyncConfig } from './sync/config.ts';

const texts = { notConnected: 'nc', unauthorized: 'un', offline: 'off', failed: 'fail' };

describe('failureMessage', () => {
  it('has a sentence for each way a read can fail', () => {
    expect(failureMessage('not-connected', texts)).toBe('nc');
    expect(failureMessage({ kind: 'unauthorized' }, texts)).toBe('un');
    expect(failureMessage({ kind: 'network' }, texts)).toBe('off');
    expect(failureMessage({ kind: 'timeout' }, texts)).toBe('off');
    expect(failureMessage({ kind: 'server-error', status: 500 }, texts)).toBe('fail');
    expect(failureMessage({ kind: 'bad-answer' }, texts)).toBe('fail');
  });
});

async function connected(): Promise<MemoryStorage> {
  const storage = new MemoryStorage();
  await saveSyncConfig(storage, { server: 'https://pc.ts.net', token: 'tok' });
  return storage;
}

describe('createServerRead', () => {
  it('says it is not connected, without asking, when there is no connection', async () => {
    const states: ServerReadState[] = [];
    let asked = 0;
    const reader = createServerRead<string>({
      storage: () => new MemoryStorage(),
      read: async () => {
        asked++;
        return { kind: 'ok', snapshot: 'x' };
      },
      keep: () => {},
      onchange: (s) => states.push(s),
    });
    await reader.refresh();
    expect(asked).toBe(0);
    expect(states.at(-1)).toEqual({ loading: false, failure: 'not-connected' });
  });

  it('keeps an answer and reports it finished without a failure', async () => {
    const storage = await connected();
    const kept: string[] = [];
    const states: ServerReadState[] = [];
    const reader = createServerRead<string>({
      storage: () => storage,
      read: async () => ({ kind: 'ok', snapshot: 'answer' }),
      keep: (s) => {
        kept.push(s);
      },
      onchange: (s) => states.push(s),
    });
    await reader.refresh();
    expect(kept).toEqual(['answer']);
    expect(states[0]).toEqual({ loading: true, failure: null });
    expect(states.at(-1)).toEqual({ loading: false, failure: null });
  });

  it('reports a failed read and keeps nothing; a later good read clears it', async () => {
    const storage = await connected();
    const kept: string[] = [];
    let answer: ReadAnswer<string> = { kind: 'network' };
    const states: ServerReadState[] = [];
    const reader = createServerRead<string>({
      storage: () => storage,
      read: async () => answer,
      keep: (s) => {
        kept.push(s);
      },
      onchange: (s) => states.push(s),
    });
    await reader.refresh();
    expect(kept).toEqual([]);
    expect(states.at(-1)).toEqual({ loading: false, failure: { kind: 'network' } });
    answer = { kind: 'ok', snapshot: 'back' };
    await reader.refresh();
    expect(kept).toEqual(['back']);
    expect(states.at(-1)).toEqual({ loading: false, failure: null });
  });

  it('keeps an old answer but lets only the newest read set the state', async () => {
    const storage = await connected();
    const gates: ((a: ReadAnswer<string>) => void)[] = [];
    const kept: string[] = [];
    const states: ServerReadState[] = [];
    const reader = createServerRead<string>({
      storage: () => storage,
      read: () => new Promise((resolve) => gates.push(resolve)),
      keep: (s) => {
        kept.push(s);
      },
      onchange: (s) => states.push(s),
    });
    const first = reader.refresh();
    const second = reader.refresh();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    // The newest read finishes first, then the older one, which fails.
    gates[1]({ kind: 'ok', snapshot: 'newest' });
    await second;
    gates[0]({ kind: 'network' });
    await first;
    expect(kept).toEqual(['newest']);
    expect(states.at(-1)).toEqual({ loading: false, failure: null });
  });

  it('forgets a failure on request', async () => {
    const storage = await connected();
    const states: ServerReadState[] = [];
    const reader = createServerRead<string>({
      storage: () => storage,
      read: async () => ({ kind: 'timeout' }),
      keep: () => {},
      onchange: (s) => states.push(s),
    });
    await reader.refresh();
    reader.clearFailure();
    expect(states.at(-1)).toEqual({ loading: false, failure: null });
  });
});
