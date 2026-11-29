import { describe, expect, it } from 'vitest';
import { pendingTargetFromNotificationUrl } from './pending-link.ts';

describe('pendingTargetFromNotificationUrl', () => {
  it('accepts a recurring id and due date', () => {
    expect(pendingTargetFromNotificationUrl('cashflow://pending/42/2026-11-30')).toEqual({
      recurringId: 42,
      dueDate: '2026-11-30',
    });
  });

  it('rejects malformed, unsafe, or unrelated URLs', () => {
    for (const url of [
      '',
      'not a URL',
      'https://pending/42',
      'cashflow://widget/42',
      'cashflow://pending/42',
      'cashflow://pending/0',
      'cashflow://pending/42/2026-02-30',
      'cashflow://pending/42/2026-11-30/another',
      'cashflow://pending/42/2026-11-30?next=43',
      'cashflow://pending/42/2026-11-30#other',
      'cashflow://user@pending/42/2026-11-30',
      'cashflow://pending:123/42/2026-11-30',
      'cashflow://pending/9007199254740992/2026-11-30',
    ]) {
      expect(pendingTargetFromNotificationUrl(url), url).toBeNull();
    }
  });
});
