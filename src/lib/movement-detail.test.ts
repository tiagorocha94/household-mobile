import { afterEach, describe, expect, it } from 'vitest';
import { setServerModules } from './server-modules.ts';
import {
  canSave,
  detailKindFor,
  detailKindOf,
  detailState,
  leftToAssign,
  parseDetail,
  validateDetail,
  toWireDetail,
  type DetailLine,
  type MovementDetail,
} from './movement-detail.ts';

const line = (instrumentId: number, amountCents: number, valueCents: number | null = null) =>
  ({ instrumentId, amountCents, valueCents }) satisfies DetailLine;

const invest = (...lines: DetailLine[]): MovementDetail => ({
  kind: 'investments',
  accountId: 2,
  lines,
});

describe('detailKindOf', () => {
  it('follows the role of the category', () => {
    expect(detailKindOf('Savings')).toBe('savings');
    expect(detailKindOf('Objectives')).toBe('goals');
    expect(detailKindOf('Investments')).toBe('investments');
    expect(detailKindOf('Mortgage')).toBe('credit');
  });

  it('is null for other categories and unknown names', () => {
    expect(detailKindOf('Groceries')).toBeNull();
    expect(detailKindOf('Nothing')).toBeNull();
  });
});

describe('detailState', () => {
  it('is none for a category that takes no detail', () => {
    expect(detailState('Groceries', 1000, null)).toBe('none');
  });

  it('is missing without a detail, or with one of another kind', () => {
    expect(detailState('Investments', 30000, null)).toBe('missing');
    expect(
      detailState('Investments', 30000, { kind: 'savings', accountId: 1, valueCents: null }),
    ).toBe('missing');
  });

  it('treats a savings account as all there is to say', () => {
    expect(detailState('Savings', 5000, { kind: 'savings', accountId: 1, valueCents: null })).toBe(
      'complete',
    );
  });

  it('treats an insurance policy as all there is to say, and misses it without one', () => {
    expect(detailState('Insurance', 3800, { kind: 'insurance', policyId: 8 })).toBe('complete');
    expect(detailState('Insurance', 3800, null)).toBe('missing');
  });

  it('treats a goal account as all there is to say, and misses it without one', () => {
    expect(detailState('Objectives', 5000, { kind: 'goals', accountId: 1 })).toBe('complete');
    expect(detailState('Objectives', 5000, null)).toBe('missing');
    expect(
      detailState('Objectives', 5000, { kind: 'savings', accountId: 1, valueCents: null }),
    ).toBe('missing');
  });

  it('keeps a split that is not finished as missing, and can still save it', () => {
    const state = detailState('Investments', 30000, invest(line(1, 20000)));
    expect(state).toBe('missing');
    expect(canSave(state)).toBe(true);
    expect(detailState('Investments', 30000, invest())).toBe('missing');
  });

  it('is complete when the instruments add up to the expense', () => {
    expect(detailState('Investments', 30000, invest(line(1, 20000), line(2, 10000)))).toBe(
      'complete',
    );
  });

  it('is invalid, and cannot be saved, when the instruments add up to more', () => {
    const state = detailState('Investments', 30000, invest(line(1, 20000), line(2, 15000)));
    expect(state).toBe('invalid');
    expect(canSave(state)).toBe(false);
  });

  it('needs the principal and the interest of a credit to add up to the expense', () => {
    const credit = (principalCents: number, interestCents: number): MovementDetail => ({
      kind: 'credit',
      creditId: 3,
      principalCents,
      interestCents,
      extraordinary: false,
    });
    expect(detailState('Mortgage', 30000, credit(25000, 5000))).toBe('complete');
    expect(detailState('Mortgage', 30000, credit(25000, 4000))).toBe('invalid');
    expect(detailState('Mortgage', 30000, credit(40000, -10000))).toBe('invalid');
  });
});

describe('leftToAssign', () => {
  it('is what no instrument has yet, and negative when over', () => {
    expect(leftToAssign(30000, [line(1, 25000)])).toBe(5000);
    expect(leftToAssign(30000, [line(1, 35000)])).toBe(-5000);
  });
});

describe('toWireDetail', () => {
  it('names the account entityId and leaves out a value that was not given', () => {
    expect(toWireDetail(invest(line(5, 20000, 410000), line(6, 10000)))).toEqual({
      investments: {
        entityId: 2,
        lines: [
          { instrumentId: 5, amountCents: 20000, valueCents: 410000 },
          { instrumentId: 6, amountCents: 10000 },
        ],
      },
    });
  });

  it('keeps a value of zero, which is not the same as none', () => {
    expect(toWireDetail(invest(line(5, 100, 0)))).toEqual({
      investments: { entityId: 2, lines: [{ instrumentId: 5, amountCents: 100, valueCents: 0 }] },
    });
  });

  it('writes an insurance payment as the policy alone', () => {
    expect(toWireDetail({ kind: 'insurance', policyId: 8 })).toEqual({
      insurance: { policyId: 8 },
    });
  });

  it('writes a goal deposit as the account alone', () => {
    expect(toWireDetail({ kind: 'goals', accountId: 4 })).toEqual({ goals: { accountId: 4 } });
  });

  it('writes a savings deposit and a credit payment', () => {
    expect(toWireDetail({ kind: 'savings', accountId: 1, valueCents: null })).toEqual({
      savings: { accountId: 1 },
    });
    expect(toWireDetail({ kind: 'savings', accountId: 1, valueCents: 520000 })).toEqual({
      savings: { accountId: 1, valueCents: 520000 },
    });
    expect(
      toWireDetail({
        kind: 'credit',
        creditId: 3,
        principalCents: 25000,
        interestCents: 5000,
        extraordinary: true,
      }),
    ).toEqual({
      credit: { creditId: 3, principalCents: 25000, interestCents: 5000, extraordinary: true },
    });
  });
});

describe('parseDetail', () => {
  it('reads each kind and gives back what was written', () => {
    for (const detail of [
      { kind: 'savings', accountId: 1, valueCents: null },
      { kind: 'savings', accountId: 1, valueCents: 520000 },
      { kind: 'goals', accountId: 4 },
      { kind: 'insurance', policyId: 8 },
      invest(line(1, 100), line(2, 200, 5000)),
      { kind: 'credit', creditId: 3, principalCents: 1, interestCents: 0, extraordinary: false },
    ] as MovementDetail[]) {
      expect(parseDetail(JSON.parse(JSON.stringify(detail)))).toEqual(detail);
    }
  });

  it('refuses anything that is not a detail', () => {
    for (const bad of [
      null,
      [],
      { kind: 'other' },
      { kind: 'savings', accountId: 0 },
      { kind: 'savings', accountId: 1.5 },
      { kind: 'goals', accountId: 0 },
      { kind: 'goals' },
      {
        kind: 'investments',
        accountId: 2,
        lines: [{ instrumentId: 1, amountCents: 0, valueCents: null }],
      },
      { kind: 'investments', accountId: 2, lines: [line(1, 1), line(1, 2)] },
      { kind: 'investments', accountId: 2, lines: [{ instrumentId: 1, amountCents: 5 }] },
      { kind: 'credit', creditId: 3, principalCents: -1, interestCents: 0, extraordinary: false },
      { kind: 'credit', creditId: 3, principalCents: 1, interestCents: 0 },
    ]) {
      expect(parseDetail(bad)).toBeNull();
    }
  });
});

describe('validateDetail', () => {
  it('lets a split that is not finished through, and stops one that is over', () => {
    expect(validateDetail('Investments', 30000, invest(line(1, 10000)))).toEqual(
      invest(line(1, 10000)),
    );
    expect(() => validateDetail('Investments', 30000, invest(line(1, 40000)))).toThrow();
  });

  it('stops a detail of another kind than the category takes', () => {
    expect(() =>
      validateDetail('Groceries', 100, { kind: 'savings', accountId: 1, valueCents: null }),
    ).toThrow();
    expect(() => validateDetail('Savings', 100, invest(line(1, 1)))).toThrow();
  });
});

describe('when the server does not run the module of a detail', () => {
  afterEach(() => setServerModules(null));

  it('offers no detail for its category, but the category keeps its role', () => {
    setServerModules(['cashflow', 'goals']);
    expect(detailKindFor('Savings')).toBeNull();
    expect(detailKindFor('Mortgage')).toBeNull();
    expect(detailKindOf('Savings')).toBe('savings');
  });

  it('does not ask for a detail, so nothing is missing', () => {
    setServerModules(['cashflow']);
    expect(detailState('Investments', 30000, null)).toBe('none');
    expect(detailState('Objectives', 30000, null)).toBe('none');
  });

  it('still offers the details of the modules that run', () => {
    setServerModules(['cashflow', 'savings']);
    expect(detailKindFor('Savings')).toBe('savings');
    expect(detailKindFor('Investments')).toBeNull();
  });
});
