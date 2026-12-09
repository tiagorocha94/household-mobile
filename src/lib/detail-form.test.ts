import { afterEach, describe, expect, it } from 'vitest';
import type { Instrument } from './accounts.ts';
import { assignedCents, buildDetail, emptyDetailFields, fieldsFromDetail } from './detail-form.ts';
import { setLocale } from './i18n/index.ts';
import type { MovementDetail } from './movement-detail.ts';

afterEach(() => setLocale('en'));

const instrument = (id: number): Instrument => ({
  id,
  name: `I${id}`,
  type: 'etf',
  allocatedCents: 0,
  currentValueCents: 0,
  lastSnapshotMonth: null,
});
const two = [instrument(1), instrument(2)];

const fields = (over: Partial<ReturnType<typeof emptyDetailFields>>) => ({
  ...emptyDetailFields(),
  ...over,
});

describe('buildDetail for savings', () => {
  it('keeps nothing until an account is picked', () => {
    expect(buildDetail('savings', emptyDetailFields(), 5000, [])).toEqual({
      ok: true,
      detail: null,
    });
  });

  it('keeps the account, with the value now only when it was typed', () => {
    expect(buildDetail('savings', fields({ accountId: 1 }), 5000, [])).toEqual({
      ok: true,
      detail: { kind: 'savings', accountId: 1, valueCents: null },
    });
    expect(buildDetail('savings', fields({ accountId: 1, value: '3200,50' }), 5000, [])).toEqual({
      ok: true,
      detail: { kind: 'savings', accountId: 1, valueCents: 320050 },
    });
  });

  it('says when the value is not an amount', () => {
    const result = buildDetail('savings', fields({ accountId: 1, value: 'abc' }), 5000, []);
    expect(result.ok).toBe(false);
  });
});

describe('buildDetail for goals', () => {
  it('keeps nothing until an account is picked, then only the account', () => {
    expect(buildDetail('goals', emptyDetailFields(), 5000, [])).toEqual({ ok: true, detail: null });
    expect(buildDetail('goals', fields({ accountId: 4 }), 5000, [])).toEqual({
      ok: true,
      detail: { kind: 'goals', accountId: 4 },
    });
  });
});

describe('buildDetail for insurance', () => {
  it('keeps nothing until a policy is picked, then only the policy', () => {
    expect(buildDetail('insurance', emptyDetailFields(), 3800, [])).toEqual({
      ok: true,
      detail: null,
    });
    expect(buildDetail('insurance', fields({ accountId: 8 }), 3800, [])).toEqual({
      ok: true,
      detail: { kind: 'insurance', policyId: 8 },
    });
  });

  it('starts the fields from a saved detail', () => {
    expect(fieldsFromDetail({ kind: 'insurance', policyId: 8 }).accountId).toBe(8);
  });
});

describe('buildDetail for investments', () => {
  const invest = (lines: Record<number, { amount: string; value: string }>) =>
    fields({ accountId: 7, lines });

  it('keeps the account with no lines while nothing is assigned', () => {
    expect(buildDetail('investments', invest({}), 30000, two)).toEqual({
      ok: true,
      detail: { kind: 'investments', accountId: 7, lines: [] },
    });
  });

  it('keeps a split that is not finished, with a value only where one was typed', () => {
    const result = buildDetail(
      'investments',
      invest({ 1: { amount: '200,00', value: '4210' }, 2: { amount: '50', value: '' } }),
      30000,
      two,
    );
    expect(result).toEqual({
      ok: true,
      detail: {
        kind: 'investments',
        accountId: 7,
        lines: [
          { instrumentId: 1, amountCents: 20000, valueCents: 421000 },
          { instrumentId: 2, amountCents: 5000, valueCents: null },
        ],
      },
    });
  });

  it('refuses a split over the expense, and says by how much', () => {
    const result = buildDetail(
      'investments',
      invest({ 1: { amount: '250', value: '' }, 2: { amount: '100', value: '' } }),
      30000,
      two,
    );
    expect(result).toEqual({
      ok: false,
      errors: { total: expect.stringContaining('50,00') },
    });
  });

  it('points at the instrument whose amount or value is not an amount', () => {
    const result = buildDetail(
      'investments',
      invest({ 1: { amount: 'x', value: '' }, 2: { amount: '10', value: '-1' } }),
      30000,
      two,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors.lines ?? {})).toEqual(['1', '2']);
    }
  });

  it('ignores an instrument that is no longer in the account', () => {
    const result = buildDetail(
      'investments',
      invest({ 9: { amount: '10', value: '' } }),
      30000,
      two,
    );
    expect(result).toEqual({ ok: true, detail: { kind: 'investments', accountId: 7, lines: [] } });
  });
});

describe('buildDetail for a credit', () => {
  const pay = (principal: string, interest: string, extraordinary = false) =>
    fields({ accountId: 3, principal, interest, extraordinary });

  it('keeps nothing until a part is typed', () => {
    expect(buildDetail('credit', pay('', ''), 30000, [])).toEqual({ ok: true, detail: null });
  });

  it('takes the rest of the expense as the interest when only the principal is typed', () => {
    expect(buildDetail('credit', pay('250', ''), 30000, [])).toEqual({
      ok: true,
      detail: {
        kind: 'credit',
        creditId: 3,
        principalCents: 25000,
        interestCents: 5000,
        extraordinary: false,
      },
    });
  });

  it('takes the rest as the principal when only the interest is typed', () => {
    const result = buildDetail('credit', pay('', '50', true), 30000, []);
    expect(result).toEqual({
      ok: true,
      detail: {
        kind: 'credit',
        creditId: 3,
        principalCents: 25000,
        interestCents: 5000,
        extraordinary: true,
      },
    });
  });

  it('accepts a zero part', () => {
    const result = buildDetail('credit', pay('300', '0'), 30000, []);
    expect(result).toMatchObject({ ok: true, detail: { principalCents: 30000, interestCents: 0 } });
  });

  it('refuses parts that do not add up to the expense', () => {
    expect(buildDetail('credit', pay('250', '40'), 30000, [])).toEqual({
      ok: false,
      errors: { total: expect.stringContaining('300,00') },
    });
    expect(buildDetail('credit', pay('400', ''), 30000, []).ok).toBe(false);
  });

  it('says when a part is not an amount', () => {
    const result = buildDetail('credit', pay('x', ''), 30000, []);
    expect(result).toEqual({ ok: false, errors: { principal: expect.any(String) } });
  });

  it('waits while the expense has no valid amount', () => {
    expect(buildDetail('credit', pay('250', ''), null, [])).toEqual({ ok: true, detail: null });
  });
});

describe('fieldsFromDetail', () => {
  it('writes a stored detail back as typed text', () => {
    const detail: MovementDetail = {
      kind: 'investments',
      accountId: 7,
      lines: [{ instrumentId: 1, amountCents: 20000, valueCents: null }],
    };
    const typed = fieldsFromDetail(detail);
    expect(typed.accountId).toBe(7);
    expect(typed.lines[1]).toEqual({ amount: '200,00', value: '' });
    expect(buildDetail('investments', typed, 30000, two)).toEqual({ ok: true, detail });
  });

  it('is empty without a detail', () => {
    expect(fieldsFromDetail(null)).toEqual(emptyDetailFields());
    expect(fieldsFromDetail(undefined)).toEqual(emptyDetailFields());
  });

  it('keeps a credit and a savings detail through the text and back', () => {
    for (const detail of [
      { kind: 'savings', accountId: 2, valueCents: 150000 },
      { kind: 'goals', accountId: 6 },
      {
        kind: 'credit',
        creditId: 3,
        principalCents: 25000,
        interestCents: 5000,
        extraordinary: true,
      },
    ] as MovementDetail[]) {
      const kind = detail.kind;
      expect(buildDetail(kind, fieldsFromDetail(detail), 30000, [])).toEqual({ ok: true, detail });
    }
  });
});

describe('assignedCents', () => {
  it('adds what was typed for the instruments, ignoring what is not an amount', () => {
    const typed = fields({
      lines: { 1: { amount: '200', value: '' }, 2: { amount: 'x', value: '' } },
    });
    expect(assignedCents(typed, two)).toBe(20000);
  });
});
