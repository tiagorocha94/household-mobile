import { describe, expect, it } from 'vitest';
import { widgetActionFromUrl, widgetOpensGoals } from './widget-action.ts';

describe('widgetActionFromUrl', () => {
  it('accepts the widget expense and income actions', () => {
    expect(widgetActionFromUrl('cashflow://widget/add-expense')).toBe('expense');
    expect(widgetActionFromUrl('cashflow://widget/add-income')).toBe('income');
  });

  it('rejects other or malformed URLs', () => {
    for (const url of [
      '',
      'not a URL',
      'https://widget/add-expense',
      'cashflow://other/add-expense',
      'cashflow://widget/expense',
      'cashflow://widget/add-expense?direction=income',
      'cashflow://widget/add-income#other',
      'cashflow://user@widget/add-expense',
      'cashflow://widget:123/add-income',
    ]) {
      expect(widgetActionFromUrl(url), url).toBeNull();
    }
  });
});

describe('widgetOpensGoals', () => {
  it('accepts only the Goals widget link', () => {
    expect(widgetOpensGoals('cashflow://widget/goals')).toBe(true);
    for (const url of [
      '',
      'cashflow://widget/add-expense',
      'cashflow://widget/goals?x=1',
      'cashflow://widget/goals#x',
      'cashflow://other/goals',
      'https://widget/goals',
    ]) {
      expect(widgetOpensGoals(url), url).toBe(false);
    }
  });
});
