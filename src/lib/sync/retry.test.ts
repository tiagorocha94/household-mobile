import { describe, expect, it } from 'vitest';
import { decideStart, type SyncState } from './retry.ts';

describe('decideStart', () => {
  const state = (over: Partial<SyncState> = {}): SyncState => ({
    configured: true,
    revoked: false,
    incompatible: false,
    running: false,
    ...over,
  });

  it('starts when enrolled and idle', () => {
    expect(decideStart(state())).toEqual({ start: true });
  });

  it('does nothing before the phone is enrolled', () => {
    expect(decideStart(state({ configured: false }))).toEqual({
      start: false,
      why: 'not-configured',
    });
  });

  it('never starts for a revoked device or an incompatible server', () => {
    expect(decideStart(state({ revoked: true }))).toEqual({ start: false, why: 'revoked' });
    expect(decideStart(state({ incompatible: true }))).toEqual({
      start: false,
      why: 'incompatible',
    });
  });

  it('never starts a second sync while one runs', () => {
    expect(decideStart(state({ running: true }))).toEqual({ start: false, why: 'running' });
  });
});
