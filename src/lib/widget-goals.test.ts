import { describe, expect, it } from 'vitest';
import type { AccountData, Goal } from './goals.ts';
import { setLocale } from './i18n/index.ts';
import { buildWidgetGoals } from './widget-goals.ts';

function goal(over: Partial<Goal>): Goal {
  return {
    id: 1,
    accountId: 1,
    name: 'Goal',
    targetCents: 240000,
    startMonth: '2026-01',
    endMonth: '2026-12',
    status: 'active',
    totalMonths: 12,
    elapsedMonths: 6,
    monthlyAllocationCents: 20000,
    allocatedCents: 180000,
    expensesCents: 0,
    balanceCents: 180000,
    closingBalanceCents: null,
    progressPct: 75,
    ...over,
  };
}

const data = (goals: Goal[]): AccountData => ({
  account: { id: 1, name: 'Household', monthlyDepositCents: 100000 },
  balance: {
    depositsCents: 0,
    allocatedCents: 0,
    expensesCents: 0,
    releasedCents: 0,
    coveredCents: 0,
    balanceCents: 0,
    unallocatedCents: 0,
  },
  goals,
});

const snapshot = (goals: Goal[]) => ({
  readAt: new Date(2026, 10, 8, 9, 12).toISOString(),
  accounts: [data(goals)],
});

describe('buildWidgetGoals', () => {
  setLocale('en');

  it('has nothing to show before anything was read', () => {
    const w = buildWidgetGoals(null, false, '2026-11');
    expect(w.hasData).toBe(false);
    expect(w.rows).toEqual([]);
    expect(w.empty).not.toBe('');
  });

  it('gives the total saved and a row per active goal, the one ending first leading', () => {
    const w = buildWidgetGoals(
      snapshot([
        goal({ id: 1, name: 'Later', endMonth: '2027-03' }),
        goal({ id: 2, name: 'Sooner', endMonth: '2026-12', balanceCents: 60000 }),
      ]),
      false,
      '2026-11',
    );
    expect(w.hasData).toBe(true);
    expect(w.saved).toMatch(/^2\s400,00\s€$/);
    expect(w.rows.map((r) => r.name)).toEqual(['Sooner', 'Later']);
    expect(w.rows[0]).toMatchObject({ progressPct: 75 });
  });

  it('hides every amount but keeps the bars', () => {
    const w = buildWidgetGoals(snapshot([goal({ name: 'A' })]), true, '2026-11');
    expect(w.saved).toBe('Hidden');
    expect(w.rows[0]).toMatchObject({ saved: 'Hidden', target: 'Hidden', progressPct: 75 });
  });

  it('keeps the real amounts for the tap that shows them, when amounts are hidden', () => {
    const w = buildWidgetGoals(snapshot([goal({ name: 'A' })]), true, '2026-11');
    expect(w.hidden).toBe(true);
    expect(w.savedReal).toMatch(/^1\s800,00\s€$/);
    expect(w.rows[0].savedReal).toMatch(/^1\s800,00\s€$/);
    expect(w.rows[0].targetReal).not.toBe('Hidden');
    expect(buildWidgetGoals(snapshot([goal({})]), false, '2026-11').hidden).toBe(false);
  });

  it('leaves out goals that are planned or completed', () => {
    const w = buildWidgetGoals(
      snapshot([
        goal({ startMonth: '2027-01', endMonth: '2027-06' }),
        goal({ status: 'completed' }),
      ]),
      false,
      '2026-11',
    );
    expect(w.rows).toEqual([]);
  });

  it('says when each goal ends, also while amounts are hidden', () => {
    const shown = buildWidgetGoals(snapshot([goal({ endMonth: '2027-06' })]), false, '2026-11');
    expect(shown.rows[0].ends).toBe('Ends Jun 2027');
    const hidden = buildWidgetGoals(snapshot([goal({ endMonth: '2027-06' })]), true, '2026-11');
    expect(hidden.rows[0].ends).toBe('Ends Jun 2027');
  });

  it('gives the day it was read and the words for its age', () => {
    const w = buildWidgetGoals(snapshot([goal({})]), false, '2026-11');
    expect(w.readDay).toBe('2026-11-08');
    expect(w.updatedDaysAgo).toBe('Updated {days} days ago');
    expect(w.old).toBe('Open Goals to update');
  });
});
