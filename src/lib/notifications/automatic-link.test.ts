import { describe, expect, it } from 'vitest';
import { automaticMovementsDateFromNotificationUrl } from './automatic-link.ts';

describe('automaticMovementsDateFromNotificationUrl', () => {
  it('accepts a valid movement date', () => {
    expect(automaticMovementsDateFromNotificationUrl('cashflow://automatic/2026-11-30')).toBe(
      '2026-11-30',
    );
  });

  it('rejects malformed, unsafe, or unrelated URLs', () => {
    for (const url of [
      '',
      'not a URL',
      'https://automatic/2026-11-30',
      'cashflow://pending/2026-11-30',
      'cashflow://automatic',
      'cashflow://automatic/2026-02-30',
      'cashflow://automatic/2026-11-30/another',
      'cashflow://automatic/2026-11-30?next=1',
      'cashflow://automatic/2026-11-30#other',
      'cashflow://user@automatic/2026-11-30',
      'cashflow://automatic:123/2026-11-30',
    ]) {
      expect(automaticMovementsDateFromNotificationUrl(url), url).toBeNull();
    }
  });
});
