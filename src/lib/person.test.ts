import { describe, expect, it } from 'vitest';
import { displayName, normalizePerson } from './person.ts';

describe('normalizePerson', () => {
  it.each([
    ['alice', 'alice'],
    ['  Alice ', 'alice'],
    ['BOB', 'bob'],
    ['a', 'a'],
    ['maria-jose_2', 'maria-jose_2'],
    ['a'.repeat(32), 'a'.repeat(32)],
  ])('accepts %j as %s', (input, name) => {
    expect(normalizePerson(input)).toEqual({ ok: true, name });
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['1alice', 'invalid'],
    ['-alice', 'invalid'],
    ['_alice', 'invalid'],
    ['ali ce', 'invalid'],
    ['ali.ce', 'invalid'],
    ['alice,bob', 'invalid'],
    ['joão', 'invalid'],
    ['a'.repeat(33), 'invalid'],
  ])('refuses %j as %s', (input, error) => {
    expect(normalizePerson(input)).toEqual({ ok: false, error });
  });
});

describe('displayName', () => {
  it('capitalises the stored name for the header', () => {
    expect(displayName('alice')).toBe('Alice');
    expect(displayName('')).toBe('');
  });
});
