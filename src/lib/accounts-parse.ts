// Turns what the server answers about savings, investments, credits and insurance into the types of
// accounts.ts. The answers come over the network, so every field is checked; anything that does
// not look right makes the whole answer null instead of putting wrong numbers on a screen.
import type {
  AccountsSnapshot,
  Credit,
  DueCredit,
  GoalAccount,
  Instrument,
  InsurancePolicy,
  InvestmentAccount,
  SavingsAccount,
} from './accounts.ts';
import { POLICY_KINDS } from './accounts.ts';

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const text = (v: unknown): v is string => typeof v === 'string';
const month = (v: unknown): v is string => text(v) && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const textOrNull = (v: unknown): v is string | null => v === null || text(v);

function many<T>(v: unknown, one: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(v)) return null;
  const out: T[] = [];
  for (const item of v) {
    const parsed = one(item);
    if (parsed === null) return null;
    out.push(parsed);
  }
  return out;
}

function savingsAccount(v: unknown): SavingsAccount | null {
  if (
    !isObj(v) ||
    !int(v.id) ||
    !text(v.name) ||
    !textOrNull(v.owner) ||
    !(v.targetCents === null || int(v.targetCents)) ||
    !int(v.progressPct) ||
    !int(v.balanceCents) ||
    !(v.lastSnapshotMonth === null || month(v.lastSnapshotMonth))
  ) {
    return null;
  }
  return {
    id: v.id,
    name: v.name,
    owner: v.owner,
    targetCents: v.targetCents,
    progressPct: v.progressPct,
    balanceCents: v.balanceCents,
    lastSnapshotMonth: v.lastSnapshotMonth,
  };
}

/** The answer of `GET /savings/accounts`. */
export function parseSavingsAccounts(v: unknown): SavingsAccount[] | null {
  return many(v, savingsAccount);
}

function goalAccount(v: unknown): GoalAccount | null {
  // A server from before goal accounts had an owner says none: they all belong to the household.
  if (!isObj(v) || !int(v.id) || !text(v.name) || !(v.owner === undefined || textOrNull(v.owner))) {
    return null;
  }
  return { id: v.id, name: v.name, owner: v.owner ?? null };
}

/** The answer of `GET /goals/accounts`. */
export function parseGoalAccounts(v: unknown): GoalAccount[] | null {
  return many(v, goalAccount);
}

function instrument(v: unknown): Instrument | null {
  if (
    !isObj(v) ||
    !int(v.id) ||
    !text(v.name) ||
    !text(v.type) ||
    !int(v.allocatedCents) ||
    !int(v.currentValueCents) ||
    !(v.lastSnapshotMonth === null || month(v.lastSnapshotMonth))
  ) {
    return null;
  }
  return {
    id: v.id,
    name: v.name,
    type: v.type,
    allocatedCents: v.allocatedCents,
    currentValueCents: v.currentValueCents,
    lastSnapshotMonth: v.lastSnapshotMonth,
  };
}

/** The answer of `GET /investments/entities/{id}/instruments`. */
export function parseInstruments(v: unknown): Instrument[] | null {
  return many(v, instrument);
}

/** One item of `GET /investments/entities`: the account without its instruments yet. */
export function parseInvestmentAccounts(
  v: unknown,
): Omit<InvestmentAccount, 'instruments'>[] | null {
  return many(v, (item) => {
    if (
      !isObj(item) ||
      !int(item.id) ||
      !text(item.name) ||
      !textOrNull(item.user) ||
      !int(item.currentValueCents)
    ) {
      return null;
    }
    return {
      id: item.id,
      name: item.name,
      owner: item.user,
      currentValueCents: item.currentValueCents,
    };
  });
}

function credit(v: unknown): Credit | null {
  if (
    !isObj(v) ||
    !int(v.id) ||
    !text(v.name) ||
    !text(v.status) ||
    !(
      v.expectedDay === null ||
      (int(v.expectedDay) && v.expectedDay >= 1 && v.expectedDay <= 31)
    ) ||
    !int(v.outstandingPrincipalCents) ||
    !int(v.progressPct) ||
    !(v.lastPaymentMonth === null || month(v.lastPaymentMonth)) ||
    // A snapshot kept before the real cost was shown has no total.
    !(v.totalPaidCents === undefined || v.totalPaidCents === null || int(v.totalPaidCents))
  ) {
    return null;
  }
  return {
    id: v.id,
    name: v.name,
    status: v.status,
    totalPaidCents: v.totalPaidCents ?? null,
    expectedDay: v.expectedDay,
    outstandingPrincipalCents: v.outstandingPrincipalCents,
    progressPct: v.progressPct,
    lastPaymentMonth: v.lastPaymentMonth,
  };
}

/** The answer of `GET /credits`. */
export function parseCredits(v: unknown): Credit[] | null {
  return many(v, credit);
}

/** The answer of `GET /credits/due`. */
export function parseDueCredits(v: unknown): DueCredit[] | null {
  return many(v, (item) => {
    if (
      !isObj(item) ||
      !int(item.id) ||
      !text(item.name) ||
      !month(item.month) ||
      !int(item.expectedDay) ||
      !int(item.principalCents) ||
      !int(item.interestCents)
    ) {
      return null;
    }
    return {
      id: item.id,
      name: item.name,
      month: item.month,
      expectedDay: item.expectedDay,
      principalCents: item.principalCents,
      interestCents: item.interestCents,
    };
  });
}

function insurancePolicy(v: unknown): InsurancePolicy | null {
  if (
    !isObj(v) ||
    !int(v.id) ||
    !text(v.name) ||
    !POLICY_KINDS.some((k) => k === v.kind) ||
    !text(v.insurer) ||
    !month(v.startMonth) ||
    !(v.endMonth === null || month(v.endMonth)) ||
    !textOrNull(v.credit) ||
    !text(v.status) ||
    !int(v.totalPaidCents) ||
    !(v.lastPaymentMonth === null || month(v.lastPaymentMonth))
  ) {
    return null;
  }
  return {
    id: v.id,
    name: v.name,
    kind: v.kind as InsurancePolicy['kind'],
    insurer: v.insurer,
    startMonth: v.startMonth,
    endMonth: v.endMonth,
    credit: v.credit,
    status: v.status,
    totalPaidCents: v.totalPaidCents,
    lastPaymentMonth: v.lastPaymentMonth,
  };
}

/** The answer of `GET /insurance`. */
export function parseInsurancePolicies(v: unknown): InsurancePolicy[] | null {
  return many(v, insurancePolicy);
}

/** A snapshot kept on the phone; null when anything in it cannot be understood. */
export function parseAccountsSnapshot(v: unknown): AccountsSnapshot | null {
  if (!isObj(v) || !text(v.readAt) || Number.isNaN(Date.parse(v.readAt))) return null;
  const savings = parseSavingsAccounts(v.savings);
  // A snapshot kept before goal accounts were read has none.
  const goals = v.goals === undefined ? [] : parseGoalAccounts(v.goals);
  const credits = parseCredits(v.credits);
  const due = parseDueCredits(v.due);
  // A snapshot kept before insurance policies were read has none.
  const insurance = v.insurance === undefined ? [] : parseInsurancePolicies(v.insurance);
  const investments = many(v.investments, (item): InvestmentAccount | null => {
    if (!isObj(item)) return null;
    const head = parseInvestmentAccounts([{ ...item, user: item.owner }]);
    const instruments = parseInstruments(item.instruments);
    if (!head || !instruments) return null;
    return { ...head[0], instruments };
  });
  if (!savings || !goals || !credits || !due || !investments || !insurance) return null;
  return { readAt: v.readAt, savings, goals, investments, credits, due, insurance };
}
