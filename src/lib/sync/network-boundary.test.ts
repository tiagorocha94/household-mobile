import { describe, expect, it } from 'vitest';

// Offline first (AGENTS.md): the only code that may touch the network is the
// sync client. This reads every source file of the app and fails when anything
// else makes a request, opens a socket, or loads something from a remote
// address, so a stray `fetch` cannot slip in unnoticed.

const files = import.meta.glob(['/src/**/*.{ts,svelte,css}', '/index.html'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const CLIENT = '/src/lib/sync/client.ts';

const isTest = (path: string) => /\.test\.ts$/.test(path);

/** Ways code reaches the network. */
const NETWORK_CALLS: [string, RegExp][] = [
  ['fetch()', /\bfetch\s*\(/],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/],
  ['WebSocket', /\bWebSocket\b/],
  ['EventSource', /\bEventSource\b/],
  ['sendBeacon', /\bsendBeacon\b/],
  ['CapacitorHttp', /\bCapacitorHttp\b/],
  ['a remote import()', /\bimport\s*\(\s*['"`]https?:/],
];

/** Ways a page loads something from a remote address. */
const REMOTE_LOADS: [string, RegExp][] = [
  ['a remote src or href', /\b(?:src|href|action|poster)\s*=\s*["']\s*(?:https?:)?\/\//i],
  ['a remote CSS url()', /url\(\s*["']?\s*(?:https?:)?\/\//i],
  ['a remote CSS @import', /@import\s+(?:url\(\s*)?["']?\s*(?:https?:)?\/\//i],
];

describe('network boundary', () => {
  it('looks at the app sources', () => {
    const paths = Object.keys(files);
    expect(paths).toContain('/index.html');
    expect(paths).toContain(CLIENT);
    expect(paths.filter((p) => p.endsWith('.svelte')).length).toBeGreaterThan(10);
  });

  it('keeps every network call inside the sync client', () => {
    const offenders: string[] = [];
    for (const [path, text] of Object.entries(files)) {
      if (path === CLIENT || isTest(path)) continue;
      for (const [name, pattern] of NETWORK_CALLS) {
        if (pattern.test(text)) offenders.push(`${path}: ${name}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('loads nothing from a remote address (no remote fonts, scripts or styles)', () => {
    const offenders: string[] = [];
    for (const [path, text] of Object.entries(files)) {
      if (isTest(path)) continue;
      for (const [name, pattern] of REMOTE_LOADS) {
        if (pattern.test(text)) offenders.push(`${path}: ${name}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('actually detects what it is looking for', () => {
    const sample = 'const r = await fetch("https://x"); new WebSocket("wss://x");';
    expect(NETWORK_CALLS.filter(([, p]) => p.test(sample)).map(([n]) => n)).toEqual([
      'fetch()',
      'WebSocket',
    ]);
    expect(REMOTE_LOADS.some(([, p]) => p.test('<script src="https://cdn.x/a.js">'))).toBe(true);
    expect(REMOTE_LOADS.some(([, p]) => p.test('@import url("//fonts.x/css")'))).toBe(true);
    expect(REMOTE_LOADS.some(([, p]) => p.test('<a href="#top">'))).toBe(false);
  });

  it('is the sync client that uses the native HTTP plugin', () => {
    expect(files[CLIENT]).toMatch(/CapacitorHttp/);
  });
});
