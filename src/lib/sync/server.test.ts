import { describe, expect, it } from 'vitest';
import { configuredServer } from './server.ts';

describe('configuredServer', () => {
  it('returns the address without a trailing slash', () => {
    expect(configuredServer('https://pc.tail.ts.net/')).toBe('https://pc.tail.ts.net');
  });

  it('is null when empty, plain http or not an address', () => {
    for (const raw of ['', '  ', 'http://pc.tail.ts.net', 'nonsense']) {
      expect(configuredServer(raw)).toBeNull();
    }
  });
});
