import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './i18n/index.ts';
import { scheduleText } from './recurring-text.ts';

afterEach(() => setLocale('en'));

describe('scheduleText', () => {
  it('says the day of a monthly schedule, without a leading zero', () => {
    expect(scheduleText({ frequency: 'monthly', startDate: '2026-08-05' })).toBe(
      'Every month, day 5',
    );
  });

  it('says the day and month of a yearly schedule', () => {
    expect(scheduleText({ frequency: 'yearly', startDate: '2025-03-12' })).toBe(
      'Every year, 12 Mar',
    );
  });

  it('speaks Portuguese', () => {
    setLocale('pt');
    expect(scheduleText({ frequency: 'monthly', startDate: '2026-08-15' })).toBe(
      'Todos os meses, dia 15',
    );
    expect(scheduleText({ frequency: 'yearly', startDate: '2025-03-12' })).toBe(
      'Todos os anos, 12 Mar',
    );
  });
});
