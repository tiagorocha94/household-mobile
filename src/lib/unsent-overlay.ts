// What the pages that read from the server show before the server has the person's latest
// movements: the last answer with the new movements still waiting to be sent added to it, so a
// person sees what they just did. Each function returns a new answer (the one read stays as it
// is, and is what is kept) and how many movements it counted, so the page can say the figures are
// not up to date.
//
// Only new movements count. An edit or a delete of a movement the server already has is not
// counted, because the phone keeps no old amount (the same rule as the account balance). A movement
// that cannot be placed (no detail yet, or an account this phone has not read) is not counted
// either, and the next reading brings it in.
import type { AccountsSnapshot, Credit, InvestmentAccount, SavingsAccount } from './accounts.ts';
import type { Budget } from './budget.ts';
import { CATEGORIES } from './categories.ts';
import type { AccountData } from './goals.ts';
import type { GoalsSnapshot } from './goals-load.ts';
import type { SyncMovementData } from './storage/types.ts';

/** A new movement waiting to be sent. */
export type Unsent = SyncMovementData;

const monthOf = (date: string) => date.slice(0, 7);
const directionOf = (category: string) => CATEGORIES.find((c) => c.name === category)?.direction;

/** The progress of a balance towards a target, as a whole percent; 0 without a target. */
const progressOf = (balanceCents: number, targetCents: number | null) =>
  targetCents === null || targetCents <= 0 ? 0 : Math.round((balanceCents * 100) / targetCents);

export interface Overlaid<T> {
  value: T;
  /** How many of the unsent movements were counted in `value`. */
  count: number;
}

/** The unsent movements up to `month`, oldest first, so values given later win. */
function upTo(unsent: readonly Unsent[], month: string): Unsent[] {
  return unsent
    .filter((m) => monthOf(m.date) <= month)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Savings: a deposit adds to the balance; a value given says what the account is worth. */
export function overlaySavings(
  accounts: SavingsAccount[],
  unsent: readonly Unsent[],
  month: string,
): Overlaid<SavingsAccount[]> {
  let count = 0;
  const next = accounts.map((a) => ({ ...a }));
  for (const m of upTo(unsent, month)) {
    const detail = m.detail;
    if (!detail || detail.kind !== 'savings') continue;
    const account = next.find((a) => a.id === detail.accountId);
    if (!account) continue;
    if (detail.valueCents !== null) {
      account.balanceCents = detail.valueCents;
      account.lastSnapshotMonth = monthOf(m.date);
    } else {
      account.balanceCents += m.amountCents;
    }
    account.progressPct = progressOf(account.balanceCents, account.targetCents);
    count += 1;
  }
  return { value: next, count };
}

/**
 * Investments: the amount added to an instrument is added to what it holds, and a value given
 * says what it is worth now. The account's value follows its instruments.
 */
export function overlayInvestments(
  accounts: InvestmentAccount[],
  unsent: readonly Unsent[],
  month: string,
): Overlaid<InvestmentAccount[]> {
  let count = 0;
  const next = accounts.map((a) => ({ ...a, instruments: a.instruments.map((i) => ({ ...i })) }));
  for (const m of upTo(unsent, month)) {
    const detail = m.detail;
    if (!detail || detail.kind !== 'investments') continue;
    const account = next.find((a) => a.id === detail.accountId);
    if (!account) continue;
    let used = false;
    for (const line of detail.lines) {
      const instrument = account.instruments.find((i) => i.id === line.instrumentId);
      if (!instrument) continue;
      const before = instrument.currentValueCents;
      instrument.allocatedCents += line.amountCents;
      if (line.valueCents !== null) {
        instrument.currentValueCents = line.valueCents;
        instrument.lastSnapshotMonth = monthOf(m.date);
      } else {
        instrument.currentValueCents += line.amountCents;
      }
      account.currentValueCents += instrument.currentValueCents - before;
      used = true;
    }
    if (used) count += 1;
  }
  return { value: next, count };
}

/** Credits: a payment lowers what is still to pay, and a credit paid this month is no longer due. */
export function overlayCredits(
  credits: Credit[],
  due: AccountsSnapshot['due'],
  unsent: readonly Unsent[],
  month: string,
): Overlaid<{ credits: Credit[]; due: AccountsSnapshot['due'] }> {
  let count = 0;
  const next = credits.map((c) => ({ ...c }));
  let nextDue = due;
  for (const m of upTo(unsent, month)) {
    const detail = m.detail;
    if (!detail || detail.kind !== 'credit') continue;
    const credit = next.find((c) => c.id === detail.creditId);
    if (!credit) continue;
    credit.outstandingPrincipalCents = Math.max(
      0,
      credit.outstandingPrincipalCents - detail.principalCents,
    );
    credit.lastPaymentMonth = monthOf(m.date);
    nextDue = nextDue.filter((d) => !(d.id === credit.id && d.month === monthOf(m.date)));
    count += 1;
  }
  return { value: { credits: next, due: nextDue }, count };
}

export interface AccountsOverlaid {
  snapshot: AccountsSnapshot;
  counts: { savings: number; investments: number; credits: number; insurance: number };
}

/** The accounts snapshot with the unsent movements added, and how many each kind counted. */
export function overlayAccounts(
  snapshot: AccountsSnapshot,
  unsent: readonly Unsent[],
  month: string,
): AccountsOverlaid {
  const savings = overlaySavings(snapshot.savings, unsent, month);
  const investments = overlayInvestments(snapshot.investments, unsent, month);
  const credits = overlayCredits(snapshot.credits, snapshot.due, unsent, month);
  return {
    snapshot: {
      ...snapshot,
      savings: savings.value,
      investments: investments.value,
      credits: credits.value.credits,
      due: credits.value.due,
    },
    counts: {
      savings: savings.count,
      investments: investments.count,
      credits: credits.count,
      // Insurance payments are not sent from the phone yet, so nothing is waiting to be added.
      insurance: 0,
    },
  };
}

/** Goals: a deposit into a goal account adds to what it holds and to its free money. */
export function overlayGoals(
  snapshot: GoalsSnapshot,
  unsent: readonly Unsent[],
  month: string,
): Overlaid<GoalsSnapshot> {
  let count = 0;
  const accounts: AccountData[] = snapshot.accounts.map((a) => ({
    ...a,
    balance: { ...a.balance },
  }));
  for (const m of upTo(unsent, month)) {
    const detail = m.detail;
    if (!detail || detail.kind !== 'goals') continue;
    const account = accounts.find((a) => a.account.id === detail.accountId);
    if (!account) continue;
    account.balance.depositsCents += m.amountCents;
    account.balance.balanceCents += m.amountCents;
    account.balance.unallocatedCents += m.amountCents;
    count += 1;
  }
  return { value: { ...snapshot, accounts }, count };
}

/**
 * Budget: an expense of the shown month adds to what was spent, in its group when the category
 * is already listed there; an income adds to the income. A category the group does not list yet
 * only changes the totals, because the phone does not know which group the server puts it in.
 */
export function overlayBudget(budget: Budget, unsent: readonly Unsent[]): Overlaid<Budget> {
  let count = 0;
  const next: Budget = {
    ...budget,
    groups: budget.groups.map((g) => ({
      ...g,
      categories: g.categories.map((c) => ({ ...c })),
    })),
  };
  for (const m of unsent) {
    if (monthOf(m.date) !== budget.month) continue;
    const direction = directionOf(m.category);
    if (direction === 'income') {
      next.incomeCents += m.amountCents;
      next.netCents += m.amountCents;
    } else if (direction === 'expense') {
      next.expenseCents += m.amountCents;
      next.netCents -= m.amountCents;
      const group = next.groups.find((g) => g.categories.some((c) => c.name === m.category));
      if (group) {
        group.spentCents += m.amountCents;
        group.leftCents -= m.amountCents;
        const category = group.categories.find((c) => c.name === m.category);
        if (category) category.totalCents += m.amountCents;
      }
    } else {
      continue;
    }
    count += 1;
  }
  if (next.incomeCents !== budget.incomeCents) {
    // Each group's share follows the income.
    for (const g of next.groups) {
      g.budgetCents = Math.round((next.incomeCents * g.percent) / 100);
      g.leftCents = g.budgetCents - g.spentCents;
    }
  }
  for (const g of next.groups) g.categories.sort((a, b) => b.totalCents - a.totalCents);
  return { value: next, count };
}
