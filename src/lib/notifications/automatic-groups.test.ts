import { describe, expect, it } from 'vitest';
import { groupAutomaticMovementsByDate } from './automatic-groups.ts';

describe('groupAutomaticMovementsByDate', () => {
  it('creates one count per date, in date order', () => {
    expect(
      groupAutomaticMovementsByDate([
        { date: '2026-11-05' },
        { date: '2026-10-31' },
        { date: '2026-11-05' },
        { date: '2026-11-01' },
      ]),
    ).toEqual([
      { date: '2026-10-31', count: 1 },
      { date: '2026-11-01', count: 1 },
      { date: '2026-11-05', count: 2 },
    ]);
  });

  it('returns no notification groups when catch-up created nothing', () => {
    expect(groupAutomaticMovementsByDate([])).toEqual([]);
  });
});
