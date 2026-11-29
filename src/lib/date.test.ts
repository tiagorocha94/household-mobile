import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './i18n/index.ts';
import {
  addMonths,
  formatMonthShort,
  formatMonthShortYear,
  periodLabel,
  monthsOfYear,
  yearOf,
  compare,
  currentMonth,
  daysInMonth,
  formatDay,
  formatDayLong,
  formatMonth,
  isDay,
  isMonth,
  monthOf,
  nextMonth,
  previousMonth,
  today,
} from './date.ts';

describe('isDay', () => {
  it.each(['2026-03-01', '2026-12-31', '2024-02-29', '2000-02-29'])('accepts %s', (d) => {
    expect(isDay(d)).toBe(true);
  });

  it.each([
    '2026-02-30',
    '2026-02-29',
    '1900-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-03-00',
    '2026-04-31',
    '2026-1-5',
    '26-01-05',
    '2026-01-05 ',
    '2026/01/05',
    '',
  ])('refuses %j', (d) => {
    expect(isDay(d)).toBe(false);
  });
});

describe('months', () => {
  it('validates months', () => {
    expect(isMonth('2026-03')).toBe(true);
    expect(isMonth('2026-13')).toBe(false);
    expect(isMonth('2026-3')).toBe(false);
    expect(isMonth('2026-03-01')).toBe(false);
  });

  it('knows the length of a month', () => {
    expect(daysInMonth('2026-01')).toBe(31);
    expect(daysInMonth('2026-04')).toBe(30);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2026-99')).toBe(0);
  });

  it('takes the month of a day', () => {
    expect(monthOf('2026-03-22')).toBe('2026-03');
  });

  it('navigates across year boundaries', () => {
    expect(previousMonth('2026-01')).toBe('2025-12');
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(nextMonth('2026-03')).toBe('2026-04');
    expect(addMonths('2026-03', -14)).toBe('2025-01');
    expect(addMonths('2026-03', 0)).toBe('2026-03');
    expect(() => addMonths('2026-13', 1)).toThrow();
  });
});

describe('compare', () => {
  it('orders days and months chronologically', () => {
    expect(compare('2026-03-01', '2026-03-02')).toBeLessThan(0);
    expect(compare('2026-03-02', '2026-03-01')).toBeGreaterThan(0);
    expect(compare('2026-03', '2026-03')).toBe(0);
    expect(compare('2025-12-31', '2026-01-01')).toBeLessThan(0);
  });
});

describe('today', () => {
  it('uses the injected clock in local time', () => {
    expect(today(() => new Date(2026, 2, 5, 23, 59))).toBe('2026-03-05');
    expect(today(() => new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01');
    expect(currentMonth(() => new Date(2026, 10, 30, 12, 0))).toBe('2026-11');
  });
});

describe('formatting', () => {
  it('writes months and days in English', () => {
    expect(formatMonth('2026-03')).toBe('March 2026');
    expect(formatMonth('2025-12')).toBe('December 2025');
    expect(formatDay('2026-03-05')).toBe('5 Mar');
    expect(formatDay('2026-12-31')).toBe('31 Dec');
  });

  it('refuses invalid input', () => {
    expect(() => formatMonth('2026-13')).toThrow();
    expect(() => formatDay('2026-02-30')).toThrow();
  });
});

describe('chart month helpers', () => {
  it('names a month shortly', () => {
    expect(formatMonthShort('2026-03')).toBe('Mar');
    expect(formatMonthShort('2026-12')).toBe('Dec');
    expect(
      monthsOfYear(2026)
        .map(formatMonthShort)
        .every((n) => n.length === 3),
    ).toBe(true);
    expect(formatMonthShort('2026-09')).toBe('Sep');
    expect(() => formatMonthShort('2026-13')).toThrow();
  });

  it('gives the year, the months of a year and the months before one', () => {
    expect(yearOf('2026-03')).toBe(2026);
    expect(monthsOfYear(2026)).toHaveLength(12);
    expect(monthsOfYear(2026)[0]).toBe('2026-01');
    expect(monthsOfYear(2026)[11]).toBe('2026-12');
    expect(() => monthsOfYear(0)).toThrow();
  });
});

describe('periodLabel', () => {
  it('names a month or a year', () => {
    expect(periodLabel('2026-03')).toBe('Mar');
    expect(periodLabel('2026')).toBe('2026');
  });
});

describe('Portuguese', () => {
  afterEach(() => setLocale('en'));

  it('names months and days in Portuguese', () => {
    setLocale('pt');
    expect(formatMonth('2026-03')).toBe('Março 2026');
    expect(formatMonth('2026-12')).toBe('Dezembro 2026');
    expect(formatDay('2026-02-05')).toBe('5 Fev');
    expect(formatMonthShort('2026-09')).toBe('Set');
    expect(periodLabel('2026')).toBe('2026');
  });

  it('has a three-letter short name for every month', () => {
    setLocale('pt');
    for (const month of monthsOfYear(2026)) expect(formatMonthShort(month)).toHaveLength(3);
  });

  it('goes back to English', () => {
    setLocale('pt');
    setLocale('en');
    expect(formatMonth('2026-03')).toBe('March 2026');
  });
});

describe('formatDayLong', () => {
  afterEach(() => setLocale('en'));
  it('adds the year, in the language of the app', () => {
    expect(formatDayLong('2026-12-31')).toBe('31 Dec 2026');
    setLocale('pt');
    expect(formatDayLong('2026-12-31')).toBe('31 Dez 2026');
  });
});

describe('formatMonthShortYear', () => {
  it('gives the short month and two-digit year', () => {
    expect(formatMonthShortYear('2025-12')).toBe('Dec 25');
  });
});
