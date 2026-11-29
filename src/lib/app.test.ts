import { describe, expect, it } from 'vitest';
import { APP_NAME } from './app.ts';

describe('app', () => {
  it('is named Household', () => {
    expect(APP_NAME).toBe('Household');
  });
});
