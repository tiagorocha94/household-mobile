import type { Page, Route } from '@playwright/test';

/** The address the app is told to use. The browser never reaches it: the mock answers. */
const SERVER = 'https://sync.test';

export interface Operation {
  op: 'upsert' | 'delete';
  syncId: string;
  category?: string;
  date?: string;
  amountCents?: number;
  description?: string;
  /** Where the money went, as sent (see docs/modules/cashflow/sync.md of the server). */
  detail?: Record<string, unknown>;
}

export interface StoredMovement {
  category: string;
  date: string;
  amountCents: number;
  description: string;
  detail?: Record<string, unknown>;
}

interface MockGoal {
  id: number;
  name: string;
  targetCents: number;
  allocatedCents: number;
  balanceCents: number;
  elapsedMonths?: number;
  totalMonths?: number;
  /** Makes it a completed goal that closed with this balance. */
  closingCents?: number;
}

interface MockGoalAccount {
  id: number;
  name: string;
  /** Username of the owner; none (or null) means the household's. */
  owner?: string | null;
  freeCents: number;
  goals: MockGoal[];
}

type Mode = 'up' | 'down' | 'error' | 'revoked';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type,accept',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

/**
 * A stand-in for household-webapp's sync API, answering the app's requests in the
 * browser. It keeps what it was sent so tests can look at it, and can be made
 * unreachable, failing, or unwilling to accept the device.
 */
export class MockServer {
  /** How the server behaves right now. */
  mode: Mode = 'up';
  /** The movements the server holds, by sync ID. */
  readonly movements = new Map<string, StoredMovement>();
  /** Every batch of operations it was sent, in order. */
  readonly batches: Operation[][] = [];
  /** Requests that reached it (not counting preflights). */
  requests = 0;
  /** The token it accepts. */
  token = 'token-1';
  /** A note the server refuses, as for an unknown category. */
  refuseNote: string | null = null;

  /** The accounts the goals endpoints answer with; each has its goals. */
  goals: MockGoalAccount[] = [];
  /** What the savings, investments, credits and insurance endpoints answer, as the server writes it. */
  accounts: {
    savings: unknown[];
    entities: unknown[];
    /** Instruments by the id of their account. */
    instruments: Record<number, unknown[]>;
    credits: unknown[];
    due: unknown[];
    /** Left out by specs that do not care about insurance: the server then answers none. */
    insurance?: unknown[];
  } = { savings: [], entities: [], instruments: {}, credits: [], due: [], insurance: [] };
  /** The budget by group answered for each month; an empty month when a month is missing. */
  readonly budgets = new Map<string, Record<string, unknown>>();
  /** The caller's cash at the end of any month; null when no balance was typed for the person. */
  balanceCents: number | null = null;
  /** The forecast months every account answers with; a default one when null. */
  projection: unknown[] | null = null;

  private readonly codes = new Map<string, string>();

  constructor(readonly username = 'alice') {
    this.codes.set('K7QD2-M9XWP', this.token);
  }

  /** Makes a one-time code that gives `token`. */
  issueCode(code: string, token: string): void {
    this.codes.set(code, token);
  }

  /** Every sync ID sent, with how many times each was sent. */
  timesSent(): Map<string, number> {
    const times = new Map<string, number>();
    for (const op of this.batches.flat()) times.set(op.syncId, (times.get(op.syncId) ?? 0) + 1);
    return times;
  }

  async install(page: Page): Promise<void> {
    await page.route(`${SERVER}/**`, (route) => this.handle(route));
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      if (this.mode === 'down') return route.abort('connectionrefused');
      return route.fulfill({ status: 204, headers: CORS });
    }
    this.requests += 1;
    if (this.mode === 'down') return route.abort('connectionrefused');

    const path = new URL(request.url()).pathname;
    if (path === '/api/v1/info') return this.json(route, 200, { version: 'v-test', syncApi: 1 });

    if (path === '/api/v1/devices/enrol') {
      const code = (request.postDataJSON() as { code?: string }).code ?? '';
      const token = this.codes.get(code);
      if (token === undefined) return this.json(route, 401, { error: 'Invalid or expired code' });
      this.codes.delete(code);
      this.token = token;
      this.mode = 'up';
      return this.json(route, 200, { token, username: this.username, deviceName: 'phone' });
    }

    if (path === '/api/v1/sync/cashflow') {
      if (this.mode === 'revoked' || request.headers().authorization !== `Bearer ${this.token}`) {
        return this.json(route, 401, { error: 'Unauthorized' });
      }
      if (this.mode === 'error') return this.json(route, 500, { error: 'Internal Server Error' });
      const { operations } = request.postDataJSON() as { operations: Operation[] };
      this.batches.push(operations);
      return this.json(route, 200, { results: operations.map((op) => this.apply(op)) });
    }
    if (path.startsWith('/api/v1/goals/')) return this.goalsAnswer(route, path);
    if (path.startsWith('/api/v1/savings/') || path.startsWith('/api/v1/investments/')) {
      return this.accountsAnswer(route, path);
    }
    if (path === '/api/v1/credits') return this.json(route, 200, this.accounts.credits);
    if (path === '/api/v1/credits/due') return this.json(route, 200, this.accounts.due);
    if (path === '/api/v1/insurance') return this.json(route, 200, this.accounts.insurance ?? []);
    if (path.startsWith('/api/v1/cashflow/budget/')) return this.budgetAnswer(route, path);
    if (path.startsWith('/api/v1/cashflow/balance/')) return this.balanceAnswer(route, path);
    return this.json(route, 404, { error: 'Not Found' });
  }

  private accountsAnswer(route: Route, path: string): Promise<void> {
    if (route.request().headers().authorization !== `Bearer ${this.token}`) {
      return this.json(route, 401, { error: 'Unauthorized' });
    }
    if (path === '/api/v1/savings/accounts') return this.json(route, 200, this.accounts.savings);
    if (path === '/api/v1/investments/entities') {
      return this.json(route, 200, this.accounts.entities);
    }
    const instruments = /^\/api\/v1\/investments\/entities\/(\d+)\/instruments$/.exec(path);
    if (instruments) {
      return this.json(route, 200, this.accounts.instruments[Number(instruments[1])] ?? []);
    }
    return this.json(route, 404, { error: 'Not Found' });
  }

  private balanceAnswer(route: Route, path: string): Promise<void> {
    const request = route.request();
    if (this.mode === 'revoked' || request.headers().authorization !== `Bearer ${this.token}`) {
      return this.json(route, 401, { error: 'Unauthorized' });
    }
    if (this.mode === 'error') return this.json(route, 500, { error: 'Internal Server Error' });
    const month = path.slice('/api/v1/cashflow/balance/'.length);
    return this.json(route, 200, { month, balanceCents: this.balanceCents });
  }

  private budgetAnswer(route: Route, path: string): Promise<void> {
    const request = route.request();
    if (this.mode === 'revoked' || request.headers().authorization !== `Bearer ${this.token}`) {
      return this.json(route, 401, { error: 'Unauthorized' });
    }
    if (this.mode === 'error') return this.json(route, 500, { error: 'Internal Server Error' });
    const month = path.slice('/api/v1/cashflow/budget/'.length);
    const months = [...this.budgets.keys()].sort().reverse();
    return this.json(
      route,
      200,
      this.budgets.get(month) ?? {
        month,
        incomeCents: 0,
        expenseCents: 0,
        netCents: 0,
        byGroup: [],
        months,
      },
    );
  }

  private goalsAnswer(route: Route, path: string): Promise<void> {
    const request = route.request();
    if (this.mode === 'revoked' || request.headers().authorization !== `Bearer ${this.token}`) {
      return this.json(route, 401, { error: 'Unauthorized' });
    }
    if (this.mode === 'error') return this.json(route, 500, { error: 'Internal Server Error' });
    const rest = path.slice('/api/v1/goals/'.length).split('/');
    const asAccount = (a: MockGoalAccount) => ({
      id: a.id,
      name: a.name,
      owner: a.owner ?? null,
      monthlyDepositCents: 100000,
    });
    const asGoal = (a: MockGoalAccount, g: MockGoal) => ({
      id: g.id,
      accountId: a.id,
      name: g.name,
      targetCents: g.targetCents,
      startMonth: g.closingCents === undefined ? '2020-01' : '2026-01',
      endMonth: g.closingCents === undefined ? '2099-12' : '2026-03',
      status: g.closingCents === undefined ? 'active' : 'completed',
      totalMonths: g.totalMonths ?? 12,
      elapsedMonths: g.elapsedMonths ?? 6,
      monthlyAllocationCents: 10000,
      allocatedCents: g.allocatedCents,
      expensesCents: 0,
      balanceCents: g.balanceCents,
      closingBalanceCents: g.closingCents ?? null,
      progressPct: Math.round((g.balanceCents * 100) / g.targetCents),
    });
    if (rest[0] === 'accounts' && rest.length === 1) {
      return this.json(route, 200, this.goals.map(asAccount));
    }
    if (rest[0] === 'accounts') {
      const account = this.goals.find((a) => a.id === Number(rest[1]));
      if (!account) return this.json(route, 404, { error: 'Not Found' });
      if (rest[2] === 'goals')
        return this.json(
          route,
          200,
          account.goals.map((g) => asGoal(account, g)),
        );
      if (rest[2] === 'projection') {
        const free = (month: string, unallocatedCents: number, isProjection: boolean) => ({
          month,
          depositsCents: 100000,
          allocationsCents: 100000,
          expensesCents: 0,
          releasedCents: 0,
          coveredCents: 0,
          balanceCents: 500000,
          unallocatedCents,
          isProjection,
        });
        return this.json(route, 200, {
          months: this.projection ?? [
            free('2026-10', 65000, false),
            free('2026-11', 65000, false),
            free('2026-12', 20000, true),
            free('2027-03', -12000, true),
          ],
        });
      }
      const saved = account.goals.reduce((sum, g) => sum + g.balanceCents, 0);
      return this.json(route, 200, {
        account: asAccount(account),
        balance: {
          depositsCents: saved + account.freeCents,
          allocatedCents: saved,
          expensesCents: 0,
          releasedCents: 0,
          coveredCents: 0,
          balanceCents: saved + account.freeCents,
          unallocatedCents: account.freeCents,
        },
      });
    }
    for (const account of this.goals) {
      const goal = account.goals.find((g) => g.id === Number(rest[0]));
      if (goal)
        return this.json(route, 200, {
          goal: asGoal(account, goal),
          movements: [
            {
              type: 'allocation',
              amountCents: goal.allocatedCents,
              month: '2026-01',
              goalInflow: true,
            },
            ...(goal.closingCents === undefined
              ? []
              : [
                  {
                    type: 'release',
                    amountCents: goal.closingCents,
                    month: '2026-03',
                    goalInflow: false,
                  },
                ]),
          ],
        });
    }
    return this.json(route, 404, { error: 'Not Found' });
  }

  private apply(op: Operation): { syncId: string; status: string; reason?: string } {
    if (op.op === 'delete') {
      this.movements.delete(op.syncId);
      return { syncId: op.syncId, status: 'ok' };
    }
    if (this.refuseNote !== null && op.description === this.refuseNote) {
      return { syncId: op.syncId, status: 'rejected', reason: 'unknown category' };
    }
    this.movements.set(op.syncId, {
      category: op.category ?? '',
      date: op.date ?? '',
      amountCents: op.amountCents ?? 0,
      description: op.description ?? '',
      detail: op.detail,
    });
    return { syncId: op.syncId, status: 'ok' };
  }

  private json(route: Route, status: number, body: unknown): Promise<void> {
    return route.fulfill({
      status,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }
}
