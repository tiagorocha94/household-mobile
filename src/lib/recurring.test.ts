import { describe, expect, it } from 'vitest';
import {
  dueDates,
  firstOnOrAfter,
  isFrequency,
  MAX_PER_RUN,
  nextDate,
  nextDueAfterEdit,
} from './recurring.ts';

describe('isFrequency', () => {
  it('accepts monthly and yearly only', () => {
    expect(isFrequency('monthly')).toBe(true);
    expect(isFrequency('yearly')).toBe(true);
    expect(isFrequency('weekly')).toBe(false);
    expect(isFrequency('')).toBe(false);
  });
});

describe('nextDate', () => {
  it('moves a monthly date to the same day of the next month', () => {
    expect(nextDate('monthly', '2026-01-15', '2026-01-15')).toBe('2026-02-15');
    expect(nextDate('monthly', '2026-01-15', '2026-12-15')).toBe('2027-01-15');
  });

  it('cuts the day to the last day of a shorter month without drifting', () => {
    expect(nextDate('monthly', '2026-01-31', '2026-01-31')).toBe('2026-02-28');
    expect(nextDate('monthly', '2026-01-31', '2026-02-28')).toBe('2026-03-31');
    expect(nextDate('monthly', '2026-01-31', '2026-03-31')).toBe('2026-04-30');
    expect(nextDate('monthly', '2026-01-31', '2026-04-30')).toBe('2026-05-31');
    expect(nextDate('monthly', '2027-12-31', '2027-12-31')).toBe('2028-01-31');
    expect(nextDate('monthly', '2027-12-31', '2028-01-31')).toBe('2028-02-29');
  });

  it('moves a yearly date to the same day and month of the next year', () => {
    expect(nextDate('yearly', '2026-03-12', '2026-03-12')).toBe('2027-03-12');
  });

  it('puts 29 February on 28 February in a common year and back on 29 in a leap year', () => {
    expect(nextDate('yearly', '2024-02-29', '2024-02-29')).toBe('2025-02-28');
    expect(nextDate('yearly', '2024-02-29', '2027-02-28')).toBe('2028-02-29');
  });

  it('refuses an invalid day', () => {
    expect(() => nextDate('monthly', '2026-02-30', '2026-03-01')).toThrow(/invalid day/);
    expect(() => nextDate('monthly', '2026-03-01', '2026-3-1')).toThrow(/invalid day/);
  });
});

describe('firstOnOrAfter', () => {
  it('is the anchor when it is not before the date', () => {
    expect(firstOnOrAfter('monthly', '2026-11-20', '2026-11-15')).toBe('2026-11-20');
    expect(firstOnOrAfter('monthly', '2026-11-15', '2026-11-15')).toBe('2026-11-15');
  });

  it('steps forward to the first date that is not before it', () => {
    expect(firstOnOrAfter('monthly', '2026-09-20', '2026-11-15')).toBe('2026-11-20');
    expect(firstOnOrAfter('monthly', '2026-09-10', '2026-11-15')).toBe('2026-12-10');
    expect(firstOnOrAfter('yearly', '2020-03-12', '2026-11-01')).toBe('2027-03-12');
  });
});

describe('dueDates', () => {
  it('has nothing due before the next date', () => {
    expect(dueDates('monthly', '2026-12-01', '2026-12-01', '2026-11-30')).toEqual({
      dates: [],
      nextDue: '2026-12-01',
    });
  });

  it('creates the one due today and moves on', () => {
    expect(dueDates('monthly', '2026-11-01', '2026-11-01', '2026-11-01')).toEqual({
      dates: ['2026-11-01'],
      nextDue: '2026-12-01',
    });
  });

  it('catches up every missed date, each with its own date', () => {
    expect(dueDates('monthly', '2026-08-15', '2026-08-15', '2026-11-01')).toEqual({
      dates: ['2026-08-15', '2026-09-15', '2026-10-15'],
      nextDue: '2026-11-15',
    });
  });

  it('catches up a yearly movement', () => {
    expect(dueDates('yearly', '2023-03-12', '2023-03-12', '2026-11-01')).toEqual({
      dates: ['2023-03-12', '2024-03-12', '2025-03-12', '2026-03-12'],
      nextDue: '2027-03-12',
    });
  });

  it('keeps the clamped day from the anchor when catching up', () => {
    const due = dueDates('monthly', '2026-01-31', '2026-01-31', '2026-04-30');
    expect(due.dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(due.nextDue).toBe('2026-05-31');
  });

  it('stops at the cap and leaves the rest for the next run', () => {
    const first = dueDates('monthly', '2000-01-01', '2000-01-01', '2026-11-01');
    expect(first.dates).toHaveLength(MAX_PER_RUN);
    expect(first.nextDue).toBe('2003-01-01');
    const second = dueDates('monthly', '2000-01-01', first.nextDue, '2026-11-01', 2);
    expect(second.dates).toEqual(['2003-01-01', '2003-02-01']);
    expect(second.nextDue).toBe('2003-03-01');
  });

  it('does nothing twice: running again with the new next date finds nothing', () => {
    const first = dueDates('monthly', '2026-08-15', '2026-08-15', '2026-11-01');
    expect(dueDates('monthly', '2026-08-15', first.nextDue, '2026-11-01').dates).toEqual([]);
  });

  it('refuses an invalid today', () => {
    expect(() => dueDates('monthly', '2026-01-01', '2026-01-01', 'today')).toThrow(/invalid day/);
  });
});

describe('nextDueAfterEdit', () => {
  const old = { frequency: 'monthly', startDate: '2026-10-05', nextDue: '2026-12-05' } as const;
  it('counts a later day between the last handled date and the old next date', () => {
    expect(
      nextDueAfterEdit(old, { frequency: 'monthly', startDate: '2026-10-15' }, '2026-11-09'),
    ).toBe('2026-11-15');
  });
  it('never goes back to a date that was already handled', () => {
    expect(
      nextDueAfterEdit(old, { frequency: 'monthly', startDate: '2026-10-02' }, '2026-11-09'),
    ).toBe('2026-12-02');
  });
  it('starts at the new start date when nothing was handled yet', () => {
    const fresh = { frequency: 'monthly', startDate: '2026-11-05', nextDue: '2026-11-05' } as const;
    expect(
      nextDueAfterEdit(fresh, { frequency: 'monthly', startDate: '2026-11-20' }, '2026-11-01'),
    ).toBe('2026-11-20');
  });
});
