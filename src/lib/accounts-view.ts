// What the Accounts pages work out from the accounts read from the server: whose an account is,
// the totals, and which credits are waiting for this month's payment.
import { sameUser } from './accounts.ts';
import type {
  AccountsSnapshot,
  Credit,
  InsurancePolicy,
  InvestmentAccount,
  PolicyKind,
} from './accounts.ts';
import type { MessageKey } from './i18n/index.ts';

/** Whose an account is, from the person looking at it. */
export type Ownership = 'yours' | 'household' | 'other';

export function ownershipOf(owner: string | null, person: string | null): Ownership {
  if (owner === null) return 'household';
  return person !== null && sameUser(owner, person) ? 'yours' : 'other';
}

/** The month (`YYYY-MM`) of the latest value among the instruments of an account, or null. */
export function valueMonthOf(account: InvestmentAccount): string | null {
  const months = account.instruments.flatMap((i) =>
    i.lastSnapshotMonth ? [i.lastSnapshotMonth] : [],
  );
  return months.length === 0 ? null : months.reduce((a, b) => (a > b ? a : b));
}

export interface AccountTotals {
  savingsCents: number;
  investmentsCents: number;
  /** What is still to pay on the credits that are not paid off. */
  creditsCents: number;
  /** Every premium paid, on every policy, ended ones too. */
  insuranceCents: number;
}

export function totalsOf(snapshot: AccountsSnapshot): AccountTotals {
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  return {
    savingsCents: sum(snapshot.savings.map((a) => a.balanceCents)),
    investmentsCents: sum(snapshot.investments.map((a) => a.currentValueCents)),
    creditsCents: sum(
      snapshot.credits
        .filter((c) => c.status !== 'paid_off')
        .map((c) => c.outstandingPrincipalCents),
    ),
    insuranceCents: sum(snapshot.insurance.map((p) => p.totalPaidCents)),
  };
}

/** The month a credit is waiting for a payment in, or null when it is not due. */
export function dueMonthOf(credit: Credit, snapshot: AccountsSnapshot): string | null {
  return snapshot.due.find((d) => d.id === credit.id)?.month ?? null;
}

/** The accounts of one kind of owner: the person's own, the household's, or one other person's. */
export interface AccountGroup<T> {
  /** `yours`, `household`, or `other:<owner>` (lower case), stable across reads. */
  key: string;
  ownership: Ownership;
  /** The owner's name for another person's group; null for the other two. */
  owner: string | null;
  items: T[];
}

/**
 * Groups accounts by owner: the person's own first, then the household's, then each other
 * person (by name). A group with no accounts is never returned.
 */
export function groupByOwnership<T extends { owner: string | null }>(
  accounts: T[],
  person: string | null,
): AccountGroup<T>[] {
  const groups = new Map<string, AccountGroup<T>>();
  for (const item of accounts) {
    const ownership = ownershipOf(item.owner, person);
    const owner = ownership === 'other' ? (item.owner ?? '').trim() : null;
    const key = ownership === 'other' ? `other:${(owner ?? '').toLowerCase()}` : ownership;
    const group = groups.get(key) ?? { key, ownership, owner, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  const rank = (g: AccountGroup<T>) =>
    g.ownership === 'yours' ? 0 : g.ownership === 'household' ? 1 : 2;
  return [...groups.values()].sort(
    (a, b) => rank(a) - rank(b) || (a.owner ?? '').localeCompare(b.owner ?? ''),
  );
}

/** What was put into an investment account: the sum over its instruments. */
export function addedOf(account: InvestmentAccount): number {
  return account.instruments.reduce((sum, i) => sum + i.allocatedCents, 0);
}

/** The return as a percent with one decimal ((value − added) / added), or null without money added. */
export function returnPctOf(addedCents: number, valueCents: number): number | null {
  if (addedCents <= 0) return null;
  return Math.round(((valueCents - addedCents) / addedCents) * 1000) / 10;
}

export interface InvestmentSummary {
  addedCents: number;
  valueCents: number;
  returnPct: number | null;
}

export function summaryOf(accounts: InvestmentAccount[]): InvestmentSummary {
  const addedCents = accounts.reduce((sum, a) => sum + addedOf(a), 0);
  const valueCents = accounts.reduce((sum, a) => sum + a.currentValueCents, 0);
  return { addedCents, valueCents, returnPct: returnPctOf(addedCents, valueCents) };
}

/** The text of each kind of insurance policy. */
export const POLICY_KIND_LABELS: Record<PolicyKind, MessageKey> = {
  life: 'accounts.policyKind.life',
  home: 'accounts.policyKind.home',
  car: 'accounts.policyKind.car',
  health: 'accounts.policyKind.health',
  other: 'accounts.policyKind.other',
};

/** The policies still running and those that ended, each by name. */
export function policyGroups(policies: readonly InsurancePolicy[]): {
  active: InsurancePolicy[];
  ended: InsurancePolicy[];
} {
  const byName = (a: InsurancePolicy, b: InsurancePolicy) => a.name.localeCompare(b.name);
  return {
    active: policies.filter((p) => p.status !== 'ended').sort(byName),
    ended: policies.filter((p) => p.status === 'ended').sort(byName),
  };
}

/**
 * What a credit really cost so far (household-webapp's ADR 024): what was paid on it plus every
 * premium of the policies that name it, ended ones too. Null when the paid total is not known or no
 * policy names the credit, so the page says nothing more than it did.
 */
export function realCostOf(
  credit: Credit,
  policies: readonly InsurancePolicy[],
): { insuranceCents: number; totalCents: number } | null {
  if (credit.totalPaidCents === null) return null;
  const linked = policies.filter((p) => p.credit === credit.name);
  if (linked.length === 0) return null;
  const insuranceCents = linked.reduce((total, p) => total + p.totalPaidCents, 0);
  return { insuranceCents, totalCents: credit.totalPaidCents + insuranceCents };
}
