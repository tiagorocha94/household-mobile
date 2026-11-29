import { describe, expect, it } from 'vitest';
import { readStamp } from './goals-text.ts';

describe('readStamp', () => {
  const now = new Date(2026, 10, 8, 18, 0);

  it('says the time, and that it was today', () => {
    expect(readStamp(new Date(2026, 10, 8, 9, 12).toISOString(), now)).toMatchObject({
      today: true,
      time: '09:12',
    });
  });

  it('gives the date for an earlier day', () => {
    const earlier = new Date(2026, 10, 7, 23, 5).toISOString();
    expect(readStamp(earlier, now)).toEqual({ today: false, time: '23:05', date: '7 Nov' });
  });

  it('is null for something that is not a time', () => {
    expect(readStamp('yesterday', now)).toBeNull();
  });
});
