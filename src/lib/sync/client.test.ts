import { describe, expect, it } from 'vitest';
import { createReader, createTransport, type HttpRequest } from './client.ts';

type Options = Parameters<HttpRequest>[0];

function fake(reply: ReturnType<HttpRequest> | (() => never)) {
  const calls: Options[] = [];
  const request: HttpRequest = async (options) => {
    calls.push(options);
    if (typeof reply === 'function') return reply();
    return reply;
  };
  return { request, calls };
}

describe('the sync transport', () => {
  it('posts the code to the enrol address and reads the token', async () => {
    const { request, calls } = fake(
      Promise.resolve({
        status: 200,
        headers: {},
        data: { token: 't', username: 'alice', deviceName: 'phone' },
      }),
    );
    const result = await createTransport(request).enrol('https://pc.ts.net', 'K7QD2-M9XWP');
    expect(result).toEqual({ kind: 'ok', token: 't', username: 'alice', deviceName: 'phone' });
    expect(calls[0]).toMatchObject({
      url: 'https://pc.ts.net/api/v1/devices/enrol',
      method: 'POST',
      data: { code: 'K7QD2-M9XWP' },
    });
    expect(calls[0].headers).not.toHaveProperty('Authorization');
  });

  it('asks /info with a GET and no credentials', async () => {
    const { request, calls } = fake(
      Promise.resolve({ status: 200, headers: {}, data: '{"version":"v1","syncApi":1}' }),
    );
    expect(await createTransport(request).info('https://pc.ts.net')).toEqual({
      kind: 'ok',
      body: { version: 'v1', syncApi: 1 },
    });
    expect(calls[0]).toMatchObject({ url: 'https://pc.ts.net/api/v1/info', method: 'GET' });
    expect(calls[0].headers).not.toHaveProperty('Authorization');
  });

  it('sends a batch with the bearer token and nothing that names a person', async () => {
    const { request, calls } = fake(
      Promise.resolve({ status: 200, headers: {}, data: { results: [] } }),
    );
    const body = { operations: [{ op: 'delete' as const, syncId: 'x' }] };
    expect(await createTransport(request).send('https://pc.ts.net', 'secret', body)).toEqual({
      kind: 'ok',
      body: { results: [] },
    });
    expect(calls[0]).toMatchObject({
      url: 'https://pc.ts.net/api/v1/sync/cashflow',
      method: 'POST',
      data: body,
      headers: { Authorization: 'Bearer secret', 'Content-Type': 'application/json' },
    });
  });

  it('sets timeouts so an unreachable server cannot hang a sync', async () => {
    const { request, calls } = fake(Promise.resolve({ status: 200, headers: {}, data: {} }));
    await createTransport(request).info('https://pc.ts.net');
    expect(calls[0].connectTimeout).toBeGreaterThan(0);
    expect(calls[0].readTimeout).toBeGreaterThan(0);
  });

  it('turns a thrown error into a failure instead of throwing', async () => {
    const lost = fake(() => {
      throw new Error('Failed to connect');
    });
    const t = createTransport(lost.request);
    expect(await t.send('https://pc.ts.net', 'x', { operations: [] })).toEqual({ kind: 'network' });
    expect(await t.info('https://pc.ts.net')).toEqual({ kind: 'network' });
    expect(await t.enrol('https://pc.ts.net', 'c')).toEqual({ kind: 'network' });

    const slow = fake(() => {
      throw new Error('SocketTimeoutException: Read timed out');
    });
    expect(await createTransport(slow.request).info('https://pc.ts.net')).toEqual({
      kind: 'timeout',
    });
  });

  it('maps the status of an answer', async () => {
    const answer = (status: number) =>
      createTransport(fake(Promise.resolve({ status, headers: {}, data: {} })).request);
    expect(await answer(401).send('https://x', 't', { operations: [] })).toEqual({
      kind: 'unauthorized',
    });
    expect(await answer(500).send('https://x', 't', { operations: [] })).toEqual({
      kind: 'server-error',
      status: 500,
    });
    expect(await answer(401).enrol('https://x', 'c')).toEqual({ kind: 'invalid-code' });
  });
});

describe('the goals reader', () => {
  it('gets a goals address with the device token', async () => {
    const { request, calls } = fake(Promise.resolve({ status: 200, headers: {}, data: '[1]' }));
    const result = await createReader(request).read(
      'https://pc.ts.net',
      'tok',
      '/api/v1/goals/accounts',
    );
    expect(result).toEqual({ kind: 'ok', body: [1] });
    expect(calls[0]).toMatchObject({
      url: 'https://pc.ts.net/api/v1/goals/accounts',
      method: 'GET',
    });
    expect(calls[0].headers).toMatchObject({ Authorization: 'Bearer tok' });
  });

  it('reads savings, investments, credits and insurance, with the device token', async () => {
    for (const path of [
      '/api/v1/savings/accounts',
      '/api/v1/investments/entities/2/instruments',
      '/api/v1/credits',
      '/api/v1/credits/due',
      '/api/v1/insurance',
    ]) {
      const { request, calls } = fake(Promise.resolve({ status: 200, headers: {}, data: '[]' }));
      expect(await createReader(request).read('https://pc.ts.net', 'tok', path)).toEqual({
        kind: 'ok',
        body: [],
      });
      expect(calls[0].headers).toMatchObject({ Authorization: 'Bearer tok' });
    }
  });

  it('also reads the budget of a month, with the device token', async () => {
    const { request, calls } = fake(Promise.resolve({ status: 200, headers: {}, data: '{}' }));
    const result = await createReader(request).read(
      'https://pc.ts.net',
      'tok',
      '/api/v1/cashflow/budget/2026-03',
    );
    expect(result).toEqual({ kind: 'ok', body: {} });
    expect(calls[0].url).toBe('https://pc.ts.net/api/v1/cashflow/budget/2026-03');
    expect(calls[0].headers).toMatchObject({ Authorization: 'Bearer tok' });
  });

  it('also reads the own account balance of a month, with the device token', async () => {
    const { request, calls } = fake(Promise.resolve({ status: 200, headers: {}, data: '{}' }));
    const result = await createReader(request).read(
      'https://pc.ts.net',
      'tok',
      '/api/v1/cashflow/balance/2026-03',
    );
    expect(result).toEqual({ kind: 'ok', body: {} });
    expect(calls[0].url).toBe('https://pc.ts.net/api/v1/cashflow/balance/2026-03');
  });

  it('never sends the token anywhere else, and does not even make the request', async () => {
    const { request, calls } = fake(Promise.resolve({ status: 200, headers: {}, data: {} }));
    const reader = createReader(request);
    for (const path of [
      '/api/v1/cashflow/months',
      '/api/v1/cashflow/months/2026-03/movements',
      '/api/v1/goals/../auth/me',
      '/api/v1/cashflow/budget/../months',
      '/api/v1/cashflow/balance/../months',
      'https://evil.example/api/v1/goals/x',
      '',
    ]) {
      expect(await reader.read('https://pc.ts.net', 'tok', path)).toEqual({
        kind: 'refused',
        status: 0,
      });
    }
    expect(calls).toHaveLength(0);
  });

  it('tells a refused token, a server error and no connection apart', async () => {
    const answer = async (status: number) =>
      createReader(fake(Promise.resolve({ status, headers: {}, data: {} })).request).read(
        'https://pc.ts.net',
        't',
        '/api/v1/goals/1',
      );
    expect(await answer(401)).toEqual({ kind: 'unauthorized' });
    expect(await answer(404)).toEqual({ kind: 'refused', status: 404 });
    expect(await answer(503)).toEqual({ kind: 'server-error', status: 503 });
    const offline = fake(() => {
      throw new Error('Unable to resolve host');
    });
    expect(
      await createReader(offline.request).read('https://pc.ts.net', 't', '/api/v1/goals/1'),
    ).toEqual({ kind: 'network' });
  });
});
