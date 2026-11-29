import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './categories.ts';
import { readFileSync } from 'node:fs';
import { DARK_WEDGE_WHITE, contrast, iconColorOn, liftForDark, luminance } from './color.ts';

describe('luminance and contrast', () => {
  it('has the known extremes', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#ffffff')).toBeCloseTo(1, 10);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 10);
  });

  it('is symmetric', () => {
    expect(contrast('#16A34A', '#ffffff')).toBeCloseTo(contrast('#ffffff', '#16A34A'), 10);
  });

  it('refuses a colour that is not #RRGGBB', () => {
    expect(() => luminance('red')).toThrow();
    expect(() => luminance('#fff')).toThrow();
  });
});

describe('iconColorOn', () => {
  it('uses white on dark and medium colours', () => {
    expect(iconColorOn('#0D9488')).toBe('#ffffff');
    expect(iconColorOn('#16A34A')).toBe('#ffffff');
    expect(iconColorOn('#475569')).toBe('#ffffff');
    expect(iconColorOn('#7C3AED')).toBe('#ffffff');
  });

  it('uses dark ink on light colours', () => {
    expect(iconColorOn('#EAB308')).toBe('#15202b');
    expect(iconColorOn('#84CC16')).toBe('#15202b');
    expect(iconColorOn('#F59E0B')).toBe('#15202b');
    expect(iconColorOn('#9CA3AF')).toBe('#15202b');
  });

  it('gives every category icon at least 3:1 against its badge', () => {
    for (const c of CATEGORIES) {
      expect(contrast(iconColorOn(c.color), c.color), c.name).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('the category pie in the dark theme', () => {
  const css = readFileSync(new URL('../app.css', import.meta.url), 'utf8');
  const darkBg =
    /:root\[data-theme='dark'\]\s*\{[^}]*--bg:\s*(#[0-9a-fA-F]{6})/.exec(css)?.[1] ?? '';

  it('lifts a colour towards white', () => {
    expect(liftForDark('#000000')).toBe('#474747');
    expect(liftForDark('#ffffff')).toBe('#ffffff');
    expect(liftForDark('#475569')).toBe('#7b8593');
    expect(() => liftForDark('red')).toThrow();
  });

  it('gives every category wedge at least 3:1 against the dark page', () => {
    expect(darkBg).toMatch(/^#[0-9a-fA-F]{6}$/);
    for (const c of CATEGORIES) {
      expect(contrast(liftForDark(c.color), darkBg), c.name).toBeGreaterThanOrEqual(3);
    }
  });

  it('is the same mix the chart does in CSS', () => {
    const chart = readFileSync(
      new URL('../components/CategoryChart.svelte', import.meta.url),
      'utf8',
    );
    const percent = Math.round((1 - DARK_WEDGE_WHITE) * 100);
    expect(chart).toContain(`color-mix(in srgb, var(--wedge) ${percent}%, white)`);
  });
});
