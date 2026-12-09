// Where the money of an expense went (household-webapp's ADR 021): a deposit into a savings account
// or a goal account, contributions to the instruments of an investment account, or a payment on a
// credit, or a payment on an insurance policy. Always optional and may be partial; the server decides who can write where.
import { CATEGORIES } from './categories.ts';
import { moduleRuns, type ModuleName } from './server-modules.ts';

/** The part of an investing expense that went into one instrument. */
export interface DetailLine {
  instrumentId: number;
  /** Greater than zero. */
  amountCents: number;
  /** The instrument's value seen now; null records nothing (never a 0). */
  valueCents: number | null;
}

/** Where an expense went. One kind, set by the category's role. */
export type MovementDetail =
  | {
      kind: 'savings';
      accountId: number;
      /** The account's value seen now; null records nothing (never a 0). */
      valueCents: number | null;
    }
  | { kind: 'goals'; accountId: number }
  | { kind: 'investments'; accountId: number; lines: DetailLine[] }
  | {
      kind: 'credit';
      creditId: number;
      principalCents: number;
      interestCents: number;
      extraordinary: boolean;
    }
  /** A premium paid on a policy: the whole expense, in its month (household-webapp's ADR 024). */
  | { kind: 'insurance'; policyId: number };

/** The kind of detail a category can carry, or null when it carries none. */
export function detailKindOf(category: string): MovementDetail['kind'] | null {
  const role = CATEGORIES.find((c) => c.name === category)?.role;
  if (role === 'savings') return 'savings';
  if (role === 'goals') return 'goals';
  if (role === 'investments') return 'investments';
  if (role === 'credits') return 'credit';
  if (role === 'insurance') return 'insurance';
  return null;
}

const MODULE_OF_KIND: Record<MovementDetail['kind'], ModuleName> = {
  savings: 'savings',
  goals: 'goals',
  investments: 'investments',
  credit: 'credits',
  insurance: 'insurance',
};

/** Whether the server runs the module that keeps this kind of detail. */
export function detailKindRuns(kind: MovementDetail['kind']): boolean {
  return moduleRuns(MODULE_OF_KIND[kind]);
}

/**
 * The kind of detail the person can give for a category now: like {@link detailKindOf}, but null
 * when the server does not run the module that would keep it. Forms and warnings use this one;
 * what is stored and read back uses the plain one.
 */
export function detailKindFor(category: string): MovementDetail['kind'] | null {
  const kind = detailKindOf(category);
  return kind !== null && detailKindRuns(kind) ? kind : null;
}

/**
 * How the detail stands against the expense:
 * `none` the category takes no detail; `missing` it takes one that is not there or not finished;
 * `complete` it is all said; `invalid` it cannot be saved (the instruments add up to more than the
 * expense, or a credit's parts do not add up to it).
 */
export type DetailState = 'none' | 'missing' | 'complete' | 'invalid';

/** The cents of an investing expense that no instrument has yet; negative when over-assigned. */
export function leftToAssign(amountCents: number, lines: readonly DetailLine[]): number {
  return amountCents - lines.reduce((sum, l) => sum + l.amountCents, 0);
}

export function detailState(
  category: string,
  amountCents: number,
  detail: MovementDetail | null,
): DetailState {
  const kind = detailKindFor(category);
  if (kind === null) return 'none';
  if (detail === null || detail.kind !== kind) return 'missing';
  switch (detail.kind) {
    case 'savings':
    case 'goals':
    case 'insurance':
      return 'complete';
    case 'investments': {
      const left = leftToAssign(amountCents, detail.lines);
      if (left < 0) return 'invalid';
      return left === 0 && detail.lines.length > 0 ? 'complete' : 'missing';
    }
    case 'credit':
      return detail.principalCents >= 0 &&
        detail.interestCents >= 0 &&
        detail.principalCents + detail.interestCents === amountCents
        ? 'complete'
        : 'invalid';
  }
}

/** Whether the movement can be saved with this detail: anything but `invalid`. */
export function canSave(state: DetailState): boolean {
  return state !== 'invalid';
}

/** A detail as the sync endpoint takes it (`detail` of an upsert). */
export type WireDetail =
  | { savings: { accountId: number; valueCents?: number } }
  | { goals: { accountId: number } }
  | {
      investments: {
        entityId: number;
        lines: { instrumentId: number; amountCents: number; valueCents?: number }[];
      };
    }
  | {
      credit: {
        creditId: number;
        principalCents: number;
        interestCents: number;
        extraordinary: boolean;
      };
    }
  | { insurance: { policyId: number } };

export function toWireDetail(detail: MovementDetail): WireDetail {
  switch (detail.kind) {
    case 'savings':
      return {
        savings: {
          accountId: detail.accountId,
          ...(detail.valueCents === null ? {} : { valueCents: detail.valueCents }),
        },
      };
    case 'goals':
      return { goals: { accountId: detail.accountId } };
    case 'investments':
      return {
        investments: {
          entityId: detail.accountId,
          lines: detail.lines.map((l) => ({
            instrumentId: l.instrumentId,
            amountCents: l.amountCents,
            ...(l.valueCents === null ? {} : { valueCents: l.valueCents }),
          })),
        },
      };
    case 'insurance':
      return { insurance: { policyId: detail.policyId } };
    case 'credit':
      return {
        credit: {
          creditId: detail.creditId,
          principalCents: detail.principalCents,
          interestCents: detail.interestCents,
          extraordinary: detail.extraordinary,
        },
      };
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const id = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const cents = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

function parseLine(v: unknown): DetailLine | null {
  if (!isObj(v) || !id(v.instrumentId) || !id(v.amountCents)) return null;
  if (!(v.valueCents === null || cents(v.valueCents))) return null;
  return { instrumentId: v.instrumentId, amountCents: v.amountCents, valueCents: v.valueCents };
}

/** Reads a detail kept as JSON or entered; null when it does not have the shape of one. */
export function parseDetail(v: unknown): MovementDetail | null {
  if (!isObj(v)) return null;
  if (v.kind === 'savings') {
    const value = v.valueCents ?? null;
    return id(v.accountId) && (value === null || cents(value))
      ? { kind: 'savings', accountId: v.accountId, valueCents: value }
      : null;
  }
  if (v.kind === 'goals') return id(v.accountId) ? { kind: 'goals', accountId: v.accountId } : null;
  if (v.kind === 'investments') {
    if (!id(v.accountId) || !Array.isArray(v.lines)) return null;
    const lines: DetailLine[] = [];
    for (const item of v.lines) {
      const line = parseLine(item);
      if (line === null || lines.some((l) => l.instrumentId === line.instrumentId)) return null;
      lines.push(line);
    }
    return { kind: 'investments', accountId: v.accountId, lines };
  }
  if (v.kind === 'credit') {
    if (!id(v.creditId) || !cents(v.principalCents) || !cents(v.interestCents)) return null;
    if (typeof v.extraordinary !== 'boolean') return null;
    return {
      kind: 'credit',
      creditId: v.creditId,
      principalCents: v.principalCents,
      interestCents: v.interestCents,
      extraordinary: v.extraordinary,
    };
  }
  if (v.kind === 'insurance') {
    return id(v.policyId) ? { kind: 'insurance', policyId: v.policyId } : null;
  }
  return null;
}

/**
 * Checks a detail before it is stored: the shape, the kind the category takes, and that it can be
 * saved (not over the expense). Throws; returns the detail as it is kept.
 */
export function validateDetail(
  category: string,
  amountCents: number,
  detail: MovementDetail,
): MovementDetail {
  const parsed = parseDetail(detail);
  if (parsed === null) throw new Error('invalid detail');
  if (parsed.kind !== detailKindOf(category)) {
    throw new Error(`category ${category} cannot carry a ${parsed.kind} detail`);
  }
  if (!canSave(detailState(category, amountCents, parsed))) {
    throw new Error('the detail does not fit the amount');
  }
  return parsed;
}

/**
 * The detail a recurring movement keeps: what is known beforehand, which never includes a value
 * now (nobody can know it before the day).
 */
export function recurringDetailOf(detail: MovementDetail): MovementDetail {
  if (detail.kind === 'savings') return { ...detail, valueCents: null };
  if (detail.kind === 'investments') {
    return { ...detail, lines: detail.lines.map((l) => ({ ...l, valueCents: null })) };
  }
  return detail;
}

/**
 * The detail a movement made by a recurring one starts with: the recurring one's, when it fits the
 * amount and category of the movement, otherwise none (the movement then shows its details missing).
 */
export function detailForCreated(
  category: string,
  amountCents: number,
  template: MovementDetail | undefined,
): MovementDetail | undefined {
  if (template === undefined) return undefined;
  const kind = detailKindFor(category);
  if (kind === null || template.kind !== kind) return undefined;
  return canSave(detailState(category, amountCents, template)) ? template : undefined;
}
