# Cashflow pages

Part of the [design decisions](../design.md): the overview, hiding amounts, the simplified view and recurring movements.

## Where the money went

An expense in a category with a role on the server (Savings, Objectives, Investments, Mortgage, Insurance) can
say where it went: a deposit into a savings account, a deposit into a goal account, the
instruments an investment went into, a payment on a credit, or a payment on an insurance policy
(household-webapp's ADR 021, 022 and 024). It is always optional and may be partial: an
investment split that adds up to less than the expense is saved and kept, and only more than the
expense is refused. The detail is stored with the movement (`detail`, JSON) and goes in the same
sync request, so it reaches the server together with the movement; an edit sends the whole detail
again, and a movement without one sends none, which leaves what the server has.

The phone reads the accounts to pick from (`accounts-load.ts`) and lists only what the person can
use: their own and the household's (an account with no owner). Goal accounts have an owner
like savings accounts do; a server from before that says none, so they all count as the household's. When only one option is left it is selected and the input is
disabled (`accounts.ts`, `choiceOf`). The server has the final say on who can write where.

The movement form shows a "Where did it go? (optional)" section under the note when the category
has a role and the phone is connected (`DetailSection.svelte`, `detail-form.ts`). Savings take an
account and an optional "Balance now"; Objectives take only the goal account (no goal is chosen:
the server's allocations follow the schedule, and its Home still compares the month's totals); investments show one card per instrument, with "Added now" and an optional "Value now" side by
side (the value is enabled once an amount is typed) and a line with what the instrument holds
currently (an account with one instrument follows the expense's amount until another is typed),
and a tally "Assigned X of Y"; a credit takes the principal and the
interest, and either one alone leaves the rest of the expense to the other; Insurance takes the
policy the premium paid (policies that have not ended; the whole expense is the payment, in its
month, and the server refuses a month outside the policy's months). Saving is blocked only
for what the server would refuse. Changing to a category of another kind drops what was typed.

A movement in such a category is tagged "Details missing" on the movements list (only when the phone
is connected) until all of it is said: a savings or goal account, an insurance policy, a credit payment whose parts add up, an
investment split that adds up to the expense. The Overview tells which credits have no regular
payment recorded for this month, from the accounts last read (`CreditDueNotice.svelte`).

A recurring movement keeps what is known beforehand (`recurring.detail`): the account and the
amounts, never a value now. Each movement it creates, or a pending one that is confirmed, starts
with that detail when it fits the movement's amount (`detailForCreated`), and without one otherwise,
so it shows "Details missing" until it is filled in.

## Tags

A movement can carry up to 3 tags, such as `holiday` or `kids` (household-webapp's ADR 025). They are
stored with the movement (`tags`, a JSON list, migration 8) and follow the server's rules exactly
(`tags.ts`): trimmed, lower case, inner spaces collapsed, at most 24 characters, no comma, `|` or
control character, no duplicates, kept in alphabetical order. The storage refuses anything else, so a
tag the phone keeps is never refused by the server. The tags used before are offered while a tag is
typed (`listTags`, the most recently used first; `suggestTags` narrows them), so a common tag is never
typed twice. In the add/edit form the field (`TagsField.svelte`) shows the chosen tags as chips inside
the box with the text input, and one line of suggestions under it that scrolls sideways: the tags used
before that match what is typed, and "+ Add “text”" for a new one. Enter adds the typed tag (and does
not save the form); text still waiting when Save is pressed is added first, and refused with a message
if it is not a valid tag. At 3 tags the input is replaced by a short hint. The movements list shows the
tags as small chips under the note. How tags are sent, and re-sent when an older server gets updated, is in
[sync.md](sync.md) ("Features").
A recurring movement keeps tags too (`recurring.tags`, migration 9, the same field in its form). Each
movement it creates starts with them, a confirmed pending movement too (the confirm form has no tags
field, so it takes the recurring movement's), and they can then be changed on that movement alone.
Changing the tags of the recurring movement later does not touch movements already created.

The Movements page can be filtered by tag: the filter sheet has a Tags section under the categories
(every tag used, most recently used first, and a chosen one that no movement has any more so that it
can be undone). A movement is listed when it has **any** of the chosen tags, and both the category
and the tag choices must hold when both are used. There is no "no tag" choice. Chosen tags show as
chips beside the category chips, Reset and "Clear all" clear them too, and the choice lives with the
category choice (until the menu's Movements entry resets it).

## Showing hidden amounts

While **Hide amounts** is on, the Overview month row has an eye after the next arrow (none
when the setting is off). Tapping it shows the Overview amounts, including "In my account";
it then reads "eye off" and fills with the accent, and tapping it hides them again. The reveal
lives only in memory: leaving, locking or reopening the app, and switching the setting off,
hide everything again. Only Overview has it; Movements always shows amounts, and the other
pages keep following the setting. Widgets have their own eye (see `widgets.md`).

## Simplified view

A Settings switch, off by default and separate from Hide amounts, that makes every page cleaner.

| Page | What it hides |
| --- | --- |
| Overview | Comparison sentence, donut chart, percentages, "new this month" lines and the "In my account" line. Only categories with an amount show, with "Show all categories" to see the rest. |
| Movements | The Filter, Sort and Recurring buttons, unless one is active (so it can be switched off). |
| Goals | Only the "Where the money is" block. |
| Budget | The "Plan vs actual" tab, leaving Spent. |
| Add movement | Nothing. |

## Recurring movements

Local to the phone: nothing about it reaches household-webapp, and the sync
protocol does not change.

| Topic | Decision |
|-------|----------|
| What | A recurring movement is an income or an expense (the category decides) that repeats every month or every year. It has a category, an amount (greater than zero), an optional note, a frequency, and a start date that sets the day (monthly) or the day and month (yearly). |
| Automatic | The app creates the movements that are due when it opens and when it returns to the foreground, never in the background (the app has no timer, see Sync). A due movement gets its own date, not the day it was created, so months stay right. Missed dates are all created (catch-up). A start date in the past is allowed and creates its past movements. |
| Normal movements | A created movement is an ordinary movement: it is added through the same storage method, queued and synced like any other, and can be edited or deleted on its own. |
| No duplicates | Each recurring movement keeps `next_due`. Creating a movement and moving `next_due` forward happen in one transaction, so a date is never created twice, and deleting a created movement does not bring it back. |
| Short months | The day is kept as chosen and clamped to the last day of shorter months (the 31st becomes the 30th in April; 29 Feb becomes 28 Feb in a common year), always counted from the chosen day, so it does not drift. |
| Safety | One catch-up runs at a time, and at most 36 movements are created per recurring movement per run (a wrong phone clock cannot flood the list). |
| Editing | Changes apply to future movements only. Moving the day keeps dates already created, but a new date from today on that has not happened yet (the 5th moved to the 15th, 15th still ahead) is due this month. Deleting a recurring movement keeps the movements it already created. |
| Marker | A created movement keeps a local link (`recurring_id`, never sent). The movements list shows "Recurring" with a repeat icon, and its edit screen shows a notice with a link to the recurring movement. |
| Notice | After a catch-up that created movements, the overview shows a dismissible notice ("3 recurring movements added"); its link opens the movements list of that month with the "Recurring" quick filter on, which shows only the movements created by recurring movements (it can be switched on from the list at any time, and resets like the other list filters). |
| Screens | A "Recurring" page in the menu: list, add and edit (with delete). |
| Pause | An "Active" switch in the form. A paused one creates nothing; turned on again, it continues from its next date after today, so what was missed while paused is not created. Paused and ended ones are left out of the monthly total and shown dimmed, with a "Paused" or "Ended" line. |
| End date | Optional, picked with the phone's date picker, not before the first date. Nothing is created after it; once the next date is past it the movement is "Ended". |
| Create automatically | A switch in the form, on by default. Off: on each due date the app makes a pending movement instead of a movement, and the amount may be left empty (typed when confirmed). Paused and end-date rules behave the same. The list shows "Asks first" on such a rule. |
| To confirm | Pending movements are shown in a "To confirm" section on top of the Movements page (all months, not counted in any total) and in a dismissible notice on the overview ("3 movements to confirm", with Review; it comes back when more arrive). Tapping one opens a confirm screen: the category is fixed, the amount is the suggested one or empty, the date is the due date (changeable to the day it was paid) and the note is the rule's. Add movement creates an ordinary movement linked to the rule, queued for sync like any other; Skip this time (asks first) removes it without creating anything. They stay until confirmed or skipped, one per missed date, up to 36 per run. |
