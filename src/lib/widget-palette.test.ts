import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The home-screen widgets keep their colours in WidgetPalette.java. The accent and the
// money colours must stay the ones of the app (src/app.css), or a widget would show a
// different green than the screen it opens.
const java = readFileSync(
  'android/app/src/main/java/io/github/tiagorocha94/cashflow/WidgetPalette.java',
  'utf8',
);
const css = readFileSync('src/app.css', 'utf8');

/** `0xFF4CC1AB` in the Java file, as `#4cc1ab`. */
const hex = (digits: string) => `#${digits.toLowerCase()}`;

function javaPair(source: string): { dark: string; light: string } {
  const match = /return dark \? 0xFF([0-9A-F]{6}) : 0xFF([0-9A-F]{6});/.exec(source);
  if (!match) throw new Error(`No colour pair in: ${source}`);
  return { dark: hex(match[1]!), light: hex(match[2]!) };
}

function javaMethod(name: string): { dark: string; light: string } {
  const start = java.indexOf(`static int ${name}(`);
  return javaPair(java.slice(start, java.indexOf('}', start)));
}

function javaAccent(name: string): { dark: string; light: string } {
  const label = name === 'green' ? 'default:' : `case "${name}":`;
  const start = java.indexOf(label);
  return javaPair(java.slice(start, java.indexOf(';', start) + 1));
}

function cssAccent(name: string, dark: boolean): string {
  const selector = dark
    ? `:root[data-theme='dark'][data-accent='${name}']`
    : `[data-accent='${name}']`;
  const start = css.indexOf(`${selector} {`);
  const match = /--accent:\s*(#[0-9a-f]{6})/i.exec(css.slice(start));
  if (start < 0 || !match) throw new Error(`No ${selector} accent in app.css`);
  return match[1]!.toLowerCase();
}

function cssMoney(variable: '--in' | '--out'): { dark: string; light: string } {
  const light = new RegExp(`:root \\{[^}]*${variable}:\\s*(#[0-9a-f]{6})`, 'is').exec(css);
  const dark = new RegExp(
    `data-theme='dark'\\][^{]*\\{[^}]*${variable}:\\s*(#[0-9a-f]{6})`,
    'is',
  ).exec(css);
  if (!light || !dark) throw new Error(`No ${variable} in app.css`);
  return { light: light[1]!.toLowerCase(), dark: dark[1]!.toLowerCase() };
}

describe('widget palette', () => {
  for (const name of ['green', 'blue', 'purple', 'pink']) {
    it(`uses the app's ${name} accent in both themes`, () => {
      expect(javaAccent(name)).toEqual({
        light: cssAccent(name, false),
        dark: cssAccent(name, true),
      });
    });
  }

  it("uses the app's colours for money coming in and going out", () => {
    expect(javaMethod('income')).toEqual(cssMoney('--in'));
    expect(javaMethod('expense')).toEqual(cssMoney('--out'));
  });
});
