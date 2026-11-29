import { describe, expect, it } from 'vitest';
import { settle, type Loaded } from './loading.ts';

const wait = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('settle', () => {
  it('hands over the value as ready', async () => {
    const seen: Loaded<number>[] = [];
    settle(
      Promise.resolve(7),
      (s) => seen.push(s),
      () => false,
    );
    await wait();
    expect(seen).toEqual([{ kind: 'ready', value: 7 }]);
  });

  it('hands over a failure as an error message', async () => {
    const seen: Loaded<number>[] = [];
    settle(
      Promise.reject(new Error('disk full')),
      (s) => seen.push(s),
      () => false,
    );
    await wait();
    expect(seen).toEqual([{ kind: 'error', message: 'disk full' }]);
  });

  it('drops an answer that arrives after the screen moved on, success or failure', async () => {
    const seen: Loaded<number>[] = [];
    let stale = false;
    settle(
      Promise.resolve(1),
      (s) => seen.push(s),
      () => stale,
    );
    settle(
      Promise.reject(new Error('x')),
      (s) => seen.push(s),
      () => stale,
    );
    stale = true;
    await wait();
    expect(seen).toEqual([]);
  });

  it('decides staleness when the answer arrives, not when it was asked for', async () => {
    const seen: Loaded<number>[] = [];
    let stale = false;
    settle(
      new Promise<number>((r) => setTimeout(() => r(5), 5)),
      (s) => seen.push(s),
      () => stale,
    );
    await wait();
    stale = true;
    await new Promise((r) => setTimeout(r, 15));
    expect(seen).toEqual([]);
  });
});
