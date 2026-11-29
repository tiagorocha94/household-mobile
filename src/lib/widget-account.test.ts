import { describe, expect, it } from 'vitest';
import { NOTHING_UNSENT } from './account-balance.ts';
import type { BalanceSnapshot } from './balance-load.ts';
import { formatCents } from './money.ts';
import { buildWidgetAccount, localDay } from './widget-account.ts';

const snapshot = (balanceCents: number | null): BalanceSnapshot => ({
  readAt: '2026-11-16T10:00:00',
  month: '2026-10',
  balanceCents,
});

describe('buildWidgetAccount', () => {
  it('shows the figure with no note when nothing waits to be sent', () => {
    const w = buildWidgetAccount(snapshot(384210), NOTHING_UNSENT, false, true);
    expect(w.amount).toBe(formatCents(384210));
    expect(w.note).toBe('');
    expect(w.badge).toBe('');
    expect(w.readDay).toBe('2026-11-16');
  });

  it('adds what waits to be sent and says it is an estimate', () => {
    const w = buildWidgetAccount(
      snapshot(384210),
      { unsent: 2, netCents: -5000, differs: false },
      false,
      true,
    );
    expect(w.amount).toBe(formatCents(379210));
    expect(w.note).toBe('2 unsent');
    expect(w.badge).toBe('est.');
  });

  it('says the figure may differ when an edit or a delete waits', () => {
    const w = buildWidgetAccount(
      snapshot(1000),
      { unsent: 0, netCents: 0, differs: true },
      false,
      true,
    );
    expect(w.note).toBe('may differ');
    expect(w.badge).toBe('est.');
  });

  it('replaces the figure with the hidden word when amounts are hidden', () => {
    const w = buildWidgetAccount(snapshot(384210), NOTHING_UNSENT, true, true);
    expect(w.amount).toBe('Hidden');
    expect(w.hidden).toBe(true);
    expect(w.amountReal).toBe(formatCents(384210));
  });

  it('has no figure before anything was read, or without a balance', () => {
    expect(buildWidgetAccount(null, NOTHING_UNSENT, false, true).amount).toBeNull();
    const none = buildWidgetAccount(snapshot(null), NOTHING_UNSENT, false, true);
    expect(none.amount).toBeNull();
    expect(none.note).toBe('No balance yet');
  });

  it('asks to connect the phone, whatever was kept', () => {
    const w = buildWidgetAccount(snapshot(384210), NOTHING_UNSENT, false, false);
    expect(w.amount).toBeNull();
    expect(w.note).toBe('Connect the phone in the app');
  });
});

describe('localDay', () => {
  it('gives the day on this phone, and nothing for a bad time', () => {
    expect(localDay('2026-11-16T10:00:00')).toBe('2026-11-16');
    expect(localDay('nope')).toBe('');
  });
});
