# Pages that read from the server

Part of the [design decisions](../design.md): accounts, goals, budget and the account balance. All of them are read-only and offline-first.

## Accounts pages

The menu has an Accounts group (Savings, Investments, Credits, Insurance) between Cashflow and Plans. Like
Plans it shows only while the phone is connected, because the pages read the server
(`accounts-load.ts`) and keep the last answer, with the time it was read. They are read-only:
what goes into an account is added from the expense form. Everyone sees every account. Savings and
Investments group them by owner: Mine and Household open, each other person's accounts in a group
of their own, closed until opened; a group with no accounts is not shown (`groupByOwnership`). Each
group header sums up its accounts: Investments show what was added, the value and the return
((value − added) / added); Savings show the balance (there is no deposited total to compare
with). An investment account lists its instruments in aligned columns: added, value and return.
Only your own and the household's accounts can be picked on the form. The records are kept by month, so the pages show months, never days. Credits
show the part paid, the expected day of the month, and "not recorded" for the credits whose
payment of this month is still missing (`/credits/due`). Insurance lists the household's policies (`/insurance`, household-webapp's ADR 024), active ones first and ended ones below, each with its kind, insurer, the credit it is linked to, what was paid so far and the last payment month. Policies have no owner, so there are no groups. A credit that policies name shows its **real cost** under its numbers: what was paid on it (`totalPaidCents` of `/credits`) plus every premium of those policies, ended ones too (ADR 024). It is left out when no policy names the credit, when the server does not run insurance, or in a snapshot kept before the paid total was read. The page is left out when the server does not run insurance, and a server that has no such endpoint (404) counts as having no policies.

## Goals from the server

Goals are one of the household datasets read with the device token. Their
server access is defined by household-webapp's
[ADR 012](https://github.com/tiagorocha94/household-webapp/blob/main/docs/decisions/012-devices-read-goals.md);
the Accounts pages use the later reads from ADR 022.

| Topic | Decision |
|-------|----------|
| Scope | Household totals and graphs; no movement lists. |
| When | When Goals opens and when Refresh is pressed; never on a timer or in the background. |
| Offline | Show the cached answer and its age, then refresh. Keep it on failure and clear it on disconnect. The phone never writes goals or their allocations; the only thing it sends for them is the goal account an Objectives expense was deposited into (see `cashflow.md`). |
| Network | Only `src/lib/sync/client.ts` calls the server. |
| Pace | The phone compares the allocation with an even plan over the goal's months. |
| Balance | A goal is a virtual account that is spent down. The phone shows its balance (allocated minus spent, with what was released or covered at closing), green or red by sign; a completed goal shows the closing balance the server derived. It warns, and only warns, when the spending is over the target. The phone never completes a goal. |
| Amounts | Goals show amounts even with **Hide amounts** on because opening the page is deliberate. |
| Accounts | Show account chips only when more than one account exists. |
| Reading state | Every page that reads from the server (Goals, Budget, Savings, Investments, Credits) shows the same line, "Updated … · from the server" with a Refresh button, under its headline numbers (`ReadFreshness`), and the same reading and failure block before anything was read (`ReadStatus`). Their loading, failure and "newest read wins" logic is one function, `createServerRead` in `src/lib/server-read.ts`; a page keeps only its own answer and cache. |
| Empty pages | A page with nothing to show uses the one empty block (`EmptyState`): the page's menu icon, a title, a sentence and, only when there is something to do about it, a button. Goals, Budget, the account pages and Movements use it without a button. |
| Amount fields | Every field where an amount is typed (movement forms and category limits) is an `EuroInput`: the input with "€" at its end. |

## Household pages (budget)

The app is called **Household**. Its menu has **Cashflow** first (Overview, Movements,
Recurring, Graphs, Categories: what is added many times a month), then the pages that
show the household's data from the server under a **Plans** heading: Goals and Budget.
Settings comes last. Plans appear only while the phone is
connected, and their data is removed on disconnect. Everything on them is read
from the server, with one addition: the **new movements still waiting to be sent** are added to the
figures (`src/lib/unsent-overlay.ts`), so what a person just saved shows even when the server cannot be
reached, and a note with a clock icon says "Not up to date: includes N entries not sent yet".

| Page | A new movement adds |
|---|---|
| Goals | Its deposit to the goal account's money (the goals' own shares follow the schedule and do not change). |
| Budget | An expense of the shown month to what was spent, in its group when the category is already listed there (otherwise only to the totals); an income to the income, and each group's share follows. |
| Savings | The deposit to the balance; a balance typed on the form replaces it. |
| Investments | The amount to each instrument; a value typed on the form replaces its value, otherwise the amount is added to it. |
| Credits | The principal paid lowers what is still to pay; a payment of the due month removes the "not recorded" tag. |

Only new movements dated up to the current month count; one that cannot be placed (no detail, an
account not read yet) is not counted. Edits and deletes of movements the server already has are not
counted, because the phone keeps no old amount. After the next successful reading the page loads the
unsent movements again, so what was sent stops being added.

The Budget page reads `GET /api/v1/cashflow/budget/{month}`
([ADR 015](https://github.com/tiagorocha94/household-webapp/blob/main/docs/decisions/015-devices-read-budget.md)):
the month's income, expenses and difference, the budget groups (share, budget,
spent, left, the categories behind each) and the months that have movements.

| Topic | Decision |
|-------|----------|
| Tabs | **Spent**: a donut of each group's spending as a share of the income, with the leftover in grey (a red "Over income" row and no grey when spending is higher). **Plan vs actual**: each group's spending against its budget, red when over. |
| No income | No plan: the Spent tab shows shares of what was spent, the other tab says there is no plan yet. |
| No groups | The page says budget groups are not set up on the server. |
| When, offline, network | As for the goals: read when the page opens and on Refresh, the last answer kept per month with the time it was read, cleared on disconnect, all calls in `src/lib/sync/client.ts`. |
| Colours | The server has none for groups; the phone gives them fixed ones by position. Grey is only the leftover. |
| Amounts | Shown even with **Hide amounts** on, as on the goals pages. |

## Account balance

The top bar of the overview shows **In my account**: what the person has in their bank account, read from
`GET /api/v1/cashflow/balance/{month}`
([ADR 019](https://github.com/tiagorocha94/household-webapp/blob/main/docs/decisions/019-devices-read-their-own-balance.md)).
The server works it out from a typed bank balance and the cashflow after it
([ADR 018](https://github.com/tiagorocha94/household-webapp/blob/main/docs/decisions/018-cash-balance-from-typed-balances.md));
the phone never works out the base figure. It is the person's own: the route returns only the owner of the
device token, and nobody else's figure ever reaches the phone. The existing "Balance" under the month picker
is unchanged: it is the income minus the expenses of the month shown.

| Topic | Decision |
|-------|----------|
| Where | In the top bar, right of the person's name, so it costs no vertical space. Only on the overview, and only while connected. |
| When, offline, network | Read when the app opens or comes back to the foreground, after a save, and after movements are sent. The last answer is kept in settings (`balance.cache`) with the time it was read, shown at once, and cleared on disconnect. Calls are in `src/lib/sync/client.ts`. |
| Unsent movements | New movements still waiting to be sent are added to the last figure, so the balance moves as soon as an expense is saved, even offline. Only those dated up to the current month count. When they are sent the figure is read again, and only then do they stop being added. |
| Edits and deletes | An edit or a delete of a movement the server already has is **not** counted: the phone keeps no old amount. The note says "may differ" until the next reading. |
| The note | One short note after the label, the most important first: "may differ", "N unsent", or how old the reading is ("yesterday", "4 days ago"; nothing when read today). Any note adds a small dot. |
| No balance | A dash when no balance was typed for the person on the server. |
| Add form | A plain hint under the amount, "In my account after this: …" (not a field): the shown figure plus the movement, or only the change when editing. Not shown without a balance, with Hide amounts on, or before a valid amount is typed. |
| Amounts | Hidden with **Hide amounts**, like the other amounts on the overview. |
| Top bar | Every page's top bar (menu or back button, and the title) stays pinned while the page scrolls, with a thin line and a soft shadow under it so the content passing beneath is told apart from it. |
