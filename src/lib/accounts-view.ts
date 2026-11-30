// What the Accounts pages work out from the accounts read from the server: whose an account is,
// the totals, and which credits are waiting for this month's payment.
import { sameUser } from './accounts.ts';
import type { AccountsSnapshot, Credit, InvestmentAccount } from './accounts.ts';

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
  };
}

/** The month a credit is waiting for a payment in, or null when it is not due. */
export function dueMonthOf(credit: Credit, snapshot: AccountsSnapshot): string | null {
  return snapshot.due.find((d) => d.id === credit.id)?.month ?? null;
}
