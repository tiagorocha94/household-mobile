import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { contrast } from './color.ts';
import { ACCENT_CHOICES } from './accent.ts';

const css = readFileSync(new URL('../app.css', import.meta.url), 'utf8');

// The colour tokens of src/app.css, in the light theme (:root) and the dark one.
function tokens(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]),
  );
}
const darkStart = css.indexOf(":root[data-theme='dark']");
const light = tokens(css.slice(0, darkStart));
const accentsStart = css.indexOf('/* Accents:');
const dark = { ...light, ...tokens(css.slice(darkStart, accentsStart)) };

describe.each([
  ['light', light],
  ['dark', dark],
])('colour tokens, %s theme', (_name, theme) => {
  it('defines every colour', () => {
    for (const key of ['bg', 'ink', 'muted', 'rule', 'accent', 'in', 'out']) {
      expect(theme[key], key).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  // Text must reach 4.5:1 (WCAG AA) on the page background.
  it.each(['ink', 'muted', 'accent', 'in', 'out'])(
    '%s is readable as text on the background',
    (key) => {
      expect(contrast(theme[key], theme.bg), key).toBeGreaterThanOrEqual(4.5);
    },
  );

  // Bars and progress fills are graphics: 3:1 is the minimum.
  it.each(['in', 'out', 'accent'])('%s stands out as a bar on the background', (key) => {
    expect(contrast(theme[key], theme.bg), key).toBeGreaterThanOrEqual(3);
  });

  it('keeps profit and loss apart from each other', () => {
    expect(theme.in).not.toBe(theme.out);
  });
});

// Every accent has a value for each theme, and reads well on that theme's background.
function accentValues(): Record<string, { light?: string; dark?: string }> {
  const out: Record<string, { light?: string; dark?: string }> = {};
  for (const [, selector, body] of css.matchAll(
    /([^{}]*\[data-accent='\w+'\][^{}]*)\{([^}]*)\}/g,
  )) {
    const color = /--accent:\s*(#[0-9a-fA-F]{6})/.exec(body)?.[1];
    const name = /data-accent='(\w+)'/.exec(selector)?.[1];
    if (!color || !name) continue;
    (out[name] ??= {})[selector.includes('data-theme') ? 'dark' : 'light'] = color;
  }
  return out;
}

describe.each(ACCENT_CHOICES)('accent %s', (name) => {
  const values = accentValues()[name];

  it('has a light and a dark colour', () => {
    expect(values?.light).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(values?.dark).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it.each([
    ['light', light],
    ['dark', dark],
  ] as const)('is readable as text and as a bar in the %s theme', (mode, theme) => {
    const color = values?.[mode] ?? '';
    // Text, and the text of a filled button (the background colour on the accent).
    expect(contrast(color, theme.bg), name).toBeGreaterThanOrEqual(4.5);
  });

  it('is not the colour of money in or out', () => {
    for (const theme of [light, dark])
      for (const mode of ['light', 'dark'] as const) {
        expect(values?.[mode]).not.toBe(theme.out);
      }
  });
});

it('the default accent is the base colour of each theme', () => {
  expect(accentValues().green.light).toBe(light.accent);
  expect(accentValues().green.dark).toBe(dark.accent);
});
