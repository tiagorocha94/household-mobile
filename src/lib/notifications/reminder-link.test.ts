import { describe, expect, it } from 'vitest';
import { reminderTargetFromUrl, reminderUrl } from './reminder-link.ts';

describe('reminder links', () => {
  it('round-trips both kinds', () => {
    for (const target of [
      { kind: 'details', month: '2026-11' },
      { kind: 'snapshot', movementId: 12 },
    ] as const) {
      expect(reminderTargetFromUrl(reminderUrl(target))).toEqual(target);
    }
  });

  it('refuses anything else', () => {
    for (const url of [
      'cashflow://reminder/details/2026-13',
      'cashflow://reminder/snapshot/0',
      'cashflow://reminder/snapshot/-3',
      'cashflow://reminder/snapshot/1?x=1',
      'cashflow://reminder/other/1',
      'cashflow://pending/1/2026-11-01',
      'https://reminder/snapshot/1',
      'not a url',
    ]) {
      expect(reminderTargetFromUrl(url)).toBeNull();
    }
  });
});
