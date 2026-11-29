import { describe, expect, it } from 'vitest';
import { monthBounds } from './month-bounds.ts';

describe('monthBounds', () => {
  it('offers the month before and after the current one when there is nothing', () => {
    expect(monthBounds(null, '2026-11')).toEqual({ min: '2026-10', max: '2026-12' });
  });

  it('goes one month before the oldest movement and one after the current month', () => {
    expect(monthBounds({ first: '2026-10', last: '2026-11' }, '2026-11')).toEqual({
      min: '2026-09',
      max: '2026-12',
    });
  });

  it('keeps the current month inside when every movement is older', () => {
    expect(monthBounds({ first: '2026-03', last: '2026-05' }, '2026-11')).toEqual({
      min: '2026-02',
      max: '2026-12',
    });
  });

  it('reaches one month after the last movement in the future, and across a year', () => {
    expect(monthBounds({ first: '2026-12', last: '2027-03' }, '2026-11')).toEqual({
      min: '2026-10',
      max: '2027-04',
    });
    expect(monthBounds({ first: '2025-12', last: '2026-11' }, '2026-11').min).toBe('2025-11');
  });
});
