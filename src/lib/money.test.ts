import { describe, expect, it } from 'vitest';
import { describeParseError, formatCents, formatWholeEuros, parseEuros } from './money.ts';

describe('parseEuros', () => {
  it.each([
    ['12,50', 1250],
    ['12.50', 1250],
    ['12.5', 1250],
    ['12,5', 1250],
    ['12', 1200],
    ['0,01', 1],
    ['0.99', 99],
    ['  7,05 ', 705],
    ['007,5', 750],
    ['1234567,89', 123456789],
    ['999999999,99', 99999999999],
  ])('accepts %s as %i cents', (text, cents) => {
    expect(parseEuros(text)).toEqual({ ok: true, cents });
  });

  it('is exact where floating point is not', () => {
    // 0.07 * 100 is 7.000000000000001 in floating point.
    expect(parseEuros('0,07')).toEqual({ ok: true, cents: 7 });
    expect(parseEuros('19,99')).toEqual({ ok: true, cents: 1999 });
    expect(parseEuros('1.15')).toEqual({ ok: true, cents: 115 });
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['0', 'not-positive'],
    ['0,00', 'not-positive'],
    ['0,001', 'too-many-decimals'],
    ['12,505', 'too-many-decimals'],
    ['-1', 'invalid'],
    ['+1', 'invalid'],
    ['1e3', 'invalid'],
    ['abc', 'invalid'],
    ['12,', 'invalid'],
    [',5', 'invalid'],
    ['1.234,50', 'invalid'],
    ['1 234', 'invalid'],
    ['1,2,3', 'invalid'],
    ['1000000000', 'too-large'],
  ])('refuses %j as %s', (text, error) => {
    expect(parseEuros(text)).toEqual({ ok: false, error });
  });

  it('has a message for every error', () => {
    for (const e of [
      'empty',
      'invalid',
      'too-many-decimals',
      'not-positive',
      'too-large',
    ] as const) {
      expect(describeParseError(e)).not.toBe('');
    }
  });
});

describe('formatCents', () => {
  // Intl separates thousands and the currency sign with non-breaking spaces.
  const plain = (s: string) => s.replace(/[  ]/g, ' ');

  it('formats cents as euros with a decimal comma', () => {
    expect(plain(formatCents(12345))).toBe('123,45 €');
    expect(plain(formatCents(5))).toBe('0,05 €');
    expect(plain(formatCents(0))).toBe('0,00 €');
  });

  it('groups thousands', () => {
    expect(plain(formatCents(123456))).toBe('1 234,56 €');
    expect(plain(formatCents(123456789))).toBe('1 234 567,89 €');
  });
});

describe('formatWholeEuros', () => {
  it('rounds to whole euros for chart axes', () => {
    expect(formatWholeEuros(0).replace(/\s/g, ' ')).toBe('0 €');
    expect(formatWholeEuros(123456).replace(/\s/g, ' ')).toBe('1 235 €');
    expect(formatWholeEuros(100000).replace(/\s/g, ' ')).toBe('1 000 €');
  });
});
