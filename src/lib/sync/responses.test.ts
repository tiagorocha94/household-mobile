import { describe, expect, it } from 'vitest';
import {
  classifyEnrol,
  classifyError,
  classifyInfo,
  classifySend,
  decodeBody,
  retryAfterMs,
  type RawResponse,
} from './responses.ts';

const raw = (
  status: number,
  body: unknown = {},
  headers: Record<string, string> = {},
): RawResponse => ({
  status,
  headers,
  body,
});

describe('classifySend', () => {
  it('hands the body of a 200 on', () => {
    expect(classifySend(raw(200, { results: [] }))).toEqual({ kind: 'ok', body: { results: [] } });
  });

  it('tells a revoked device from the other failures', () => {
    expect(classifySend(raw(401))).toEqual({ kind: 'unauthorized' });
  });

  it('keeps the waiting time of a rate limit', () => {
    expect(classifySend(raw(429, {}, { 'Retry-After': '30' }))).toEqual({
      kind: 'rate-limited',
      retryAfterMs: 30_000,
    });
    expect(classifySend(raw(429))).toEqual({ kind: 'rate-limited', retryAfterMs: null });
  });

  it('calls 5xx a server problem to retry, and other statuses a refusal', () => {
    expect(classifySend(raw(500))).toEqual({ kind: 'server-error', status: 500 });
    expect(classifySend(raw(503))).toEqual({ kind: 'server-error', status: 503 });
    expect(classifySend(raw(400))).toEqual({ kind: 'refused', status: 400 });
    expect(classifySend(raw(404))).toEqual({ kind: 'refused', status: 404 });
    expect(classifySend(raw(302))).toEqual({ kind: 'refused', status: 302 });
  });
});

describe('classifyInfo', () => {
  it('shares the failures of every call', () => {
    expect(classifyInfo(raw(200, { syncApi: 1 }))).toEqual({ kind: 'ok', body: { syncApi: 1 } });
    expect(classifyInfo(raw(502))).toEqual({ kind: 'server-error', status: 502 });
  });
});

describe('classifyEnrol', () => {
  it('reads the token, the person and the device name', () => {
    expect(
      classifyEnrol(raw(200, { token: 'abc', username: 'alice', deviceName: 'Alice phone' })),
    ).toEqual({ kind: 'ok', token: 'abc', username: 'alice', deviceName: 'Alice phone' });
  });

  it('treats a 401 as a wrong, expired or used code', () => {
    expect(classifyEnrol(raw(401))).toEqual({ kind: 'invalid-code' });
  });

  it('does not accept an answer without a token', () => {
    for (const body of [
      null,
      'x',
      {},
      { token: '', username: 'a', deviceName: 'b' },
      { token: 'a' },
    ]) {
      expect(classifyEnrol(raw(200, body)), JSON.stringify(body)).toEqual({ kind: 'bad-answer' });
    }
  });

  it('keeps the other failures', () => {
    expect(classifyEnrol(raw(429, {}, { 'retry-after': '900' }))).toEqual({
      kind: 'rate-limited',
      retryAfterMs: 900_000,
    });
    expect(classifyEnrol(raw(400))).toEqual({ kind: 'refused', status: 400 });
  });
});

describe('retryAfterMs', () => {
  it('reads seconds, whatever the case of the header', () => {
    expect(retryAfterMs({ 'RETRY-AFTER': ' 7 ' })).toBe(7_000);
  });

  it('ignores dates and nonsense', () => {
    expect(retryAfterMs({ 'Retry-After': 'Wed, 21 Oct 2026 07:28:00 GMT' })).toBeNull();
    expect(retryAfterMs({ 'Retry-After': '-1' })).toBeNull();
    expect(retryAfterMs({})).toBeNull();
  });
});

describe('classifyError', () => {
  it('tells a timeout from a lost connection', () => {
    expect(classifyError(new Error('Read timed out'))).toEqual({ kind: 'timeout' });
    expect(classifyError(new Error('timeout of 10000ms exceeded'))).toEqual({ kind: 'timeout' });
    expect(classifyError(new Error('Failed to connect to /192.0.2.1:443'))).toEqual({
      kind: 'network',
    });
    expect(classifyError('weird')).toEqual({ kind: 'network' });
  });
});

describe('decodeBody', () => {
  it('parses JSON text and leaves other values alone', () => {
    expect(decodeBody('{"a":1}')).toEqual({ a: 1 });
    expect(decodeBody({ a: 1 })).toEqual({ a: 1 });
    expect(decodeBody('plain text')).toBe('plain text');
    expect(decodeBody(undefined)).toBeUndefined();
  });
});
