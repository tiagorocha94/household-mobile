// The household's savings accounts, goal accounts, investment accounts, credits and insurance
// policies as the phone knows them (household-webapp's ADR 021, 022 and 024). The pickers on the movement form list only what
// the person can use, and a single choice is selected and locked.

/** A savings account. `owner` is a username; null means it belongs to the household. */
export interface SavingsAccount {
  id: number;
  name: string;
  owner: string | null;
  targetCents: number | null;
  /** The balance as a whole percent of the target; 0 without a target. */
  progressPct: number;
  balanceCents: number;
  lastSnapshotMonth: string | null;
}

/** A goal account, where an expense of the goals role is deposited. `owner` null: the household's. */
export interface GoalAccount {
  id: number;
  name: string;
  owner: string | null;
}

/** An instrument held at an investment account, such as one ETF or one fund. */
export interface Instrument {
  id: number;
  name: string;
  /** `etf`, `fund`, `cash`, `ppr`, `certificados_aforro` or `other`. */
  type: string;
  /** What was put into it, from the contributions. */
  allocatedCents: number;
  currentValueCents: number;
  lastSnapshotMonth: string | null;
}

/**
 * An investment account (the server's "entity"), such as Trading212, with its instruments.
 * `owner` is a username; null means it belongs to the household.
 */
export interface InvestmentAccount {
  id: number;
  name: string;
  owner: string | null;
  currentValueCents: number;
  instruments: Instrument[];
}

/** A credit. Credits have no owner: anyone can add a payment. */
export interface Credit {
  id: number;
  name: string;
  /** `active` or `paid_off`. */
  status: string;
  /** The day of the month the payment is expected on, or null. */
  expectedDay: number | null;
  outstandingPrincipalCents: number;
  /** The part of the principal paid, as a whole percent. */
  progressPct: number;
  /** The month of the last payment, or null when none was recorded. */
  lastPaymentMonth: string | null;
  /** Principal and interest paid so far; null in a snapshot kept before this was read. */
  totalPaidCents: number | null;
}

/** The kinds of insurance policy the server knows. */
export const POLICY_KINDS = ['life', 'home', 'car', 'health', 'other'] as const;
export type PolicyKind = (typeof POLICY_KINDS)[number];

/** An insurance policy. Policies have no owner: anyone can pay one (household-webapp's ADR 024). */
export interface InsurancePolicy {
  id: number;
  name: string;
  kind: PolicyKind;
  insurer: string;
  startMonth: string;
  /** The last month it covers, or null while it has no end. */
  endMonth: string | null;
  /** The name of the credit that required it, or null when it is not linked to one. */
  credit: string | null;
  /** `active` or `ended`. */
  status: string;
  /** Every premium paid on it. */
  totalPaidCents: number;
  /** The month of the last payment, or null when none was recorded. */
  lastPaymentMonth: string | null;
}

/** A credit whose regular payment of this month is expected and not recorded yet. */
export interface DueCredit {
  id: number;
  name: string;
  month: string;
  expectedDay: number;
  /** The last regular payment, as the expected instalment; both 0 when there was none. */
  principalCents: number;
  interestCents: number;
}

/** Everything read from the server for the accounts. */
export interface AccountsSnapshot {
  /** When it was read, as an ISO time. */
  readAt: string;
  savings: SavingsAccount[];
  /** Empty when the server does not run goals, or when a snapshot kept before they were read. */
  goals: GoalAccount[];
  investments: InvestmentAccount[];
  credits: Credit[];
  due: DueCredit[];
  /** Empty when the server does not run insurance, or in a snapshot kept before policies were read. */
  insurance: InsurancePolicy[];
}

/**
 * Whether two usernames are the same person. Case and surrounding spaces do not matter: the
 * server's owner of an account and the name this phone was enrolled with are not always written
 * the same way ("Alice" and "alice").
 */
export function sameUser(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Whether the person can put money into an account of this owner: their own, or the household's. */
export function usableBy(owner: string | null, person: string): boolean {
  return owner === null || sameUser(owner, person);
}

/** The accounts the person can put money into, in the order they came. */
export function usableAccounts<T extends { owner: string | null }>(
  accounts: readonly T[],
  person: string,
): T[] {
  return accounts.filter((a) => usableBy(a.owner, person));
}

/** What a picker shows: the options, and the one that is chosen without asking when there is one. */
export interface Choice<T> {
  options: T[];
  /** The only option, or null when there are none or several. */
  only: T | null;
  /** True when there is nothing to choose: the input is filled in and disabled. */
  locked: boolean;
}

/** One option is selected for the person and locked; none or several are left to pick from. */
export function choiceOf<T>(options: readonly T[]): Choice<T> {
  const only = options.length === 1 ? options[0] : null;
  return { options: [...options], only, locked: only !== null };
}

/** The credits a payment can be added to: those not paid off. */
export function payableCredits(credits: readonly Credit[]): Credit[] {
  return credits.filter((c) => c.status !== 'paid_off');
}

/** The policies a premium can be paid on: those that have not ended. */
export function payablePolicies(policies: readonly InsurancePolicy[]): InsurancePolicy[] {
  return policies.filter((p) => p.status !== 'ended');
}
