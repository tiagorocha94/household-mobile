import { describe, expect, it } from 'vitest';
import { categoryWording, summaryWording } from './compare-text.ts';
import { deltaOf, type Basis } from './compare.ts';

const days: Basis = { kind: 'sameDays', toDay: 7, previousToDay: 7 };
const whole: Basis = { kind: 'whole' };

describe('categoryWording', () => {
  it('words more, less, same and new, with the compared days', () => {
    expect(categoryWording(deltaOf(22000, 21000), 'expense', days, '2026-10', false)).toEqual({
      text: expect.stringMatching(/^\+10,00.€ vs 1–7 Oct$/u),
      tone: 'worse',
    });
    expect(categoryWording(deltaOf(5000, 8500), 'expense', days, '2026-10', false)).toMatchObject({
      tone: 'better',
    });
    expect(categoryWording(deltaOf(5000, 5000), 'expense', whole, '2026-10', false)).toEqual({
      text: 'same as Oct',
      tone: 'flat',
    });
    expect(categoryWording(deltaOf(5000, 0), 'expense', whole, '2026-10', false)).toEqual({
      text: 'new this month',
      tone: 'flat',
    });
    expect(categoryWording(deltaOf(0, 0), 'expense', whole, '2026-10', false)).toBeNull();
  });

  it('shows a percentage instead of euros when amounts are hidden', () => {
    const w = categoryWording(deltaOf(22000, 20000), 'expense', days, '2026-10', true)!;
    expect(w.text).toBe('+10 % vs 1–7 Oct');
    expect(w.text).not.toMatch(/€/);
  });

  it('is green when an income grows', () => {
    expect(categoryWording(deltaOf(2200, 2000), 'income', days, '2026-10', true)!.tone).toBe(
      'better',
    );
  });
});

describe('summaryWording', () => {
  it('words both directions with the euros and the percentage', () => {
    const s = summaryWording(deltaOf(10600, 10000), deltaOf(5000, 5000), days, '2026-10', false)!;
    expect(s.basis).toBe('vs 1–7 Oct');
    expect(s.parts.map((p) => [p.label, p.wording.text, p.wording.tone])).toEqual([
      ['Expenses', expect.stringMatching(/^\+6,00.€ \(\+6 %\)$/u), 'worse'],
      ['Incomes', 'same', 'flat'],
    ]);
  });

  it('shows only the percentage while amounts are hidden', () => {
    const s = summaryWording(deltaOf(10600, 10000), deltaOf(5500, 5000), days, '2026-10', true)!;
    expect(s.parts.map((p) => p.wording.text)).toEqual(['+6 %', '+10 %']);
    expect(s.parts.map((p) => p.wording.text).join('')).not.toMatch(/€/);
  });

  it('shows a fall with a minus sign, in green for expenses', () => {
    const s = summaryWording(deltaOf(7500, 10000), deltaOf(0, 0), days, '2026-10', false)!;
    expect(s.parts[0].wording).toEqual({
      text: expect.stringMatching(/^−25,00.€ \(−25 %\)$/u),
      tone: 'better',
    });
  });

  it('names a whole month in full, and leaves out a direction with nothing', () => {
    const s = summaryWording(deltaOf(100, 200), deltaOf(0, 0), whole, '2026-10', false)!;
    expect(s.basis).toBe('vs October 2026');
    expect(s.parts).toHaveLength(1);
  });

  it('is null when there is nothing in either month', () => {
    expect(summaryWording(deltaOf(0, 0), deltaOf(0, 0), whole, '2026-10', false)).toBeNull();
  });
});
