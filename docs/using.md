# Using the app

A tour of what the app does and where to find it. The decisions and rules behind
each part are in [design.md](design.md); installing it is in
[install.md](install.md).

## First launch

The app opens at once, with no name to type. The person's name appears (in the
header and in Settings) only after connecting to the server, which gives it to the
phone; disconnecting removes it.

## Movements and the overview

- **Add** with the + button: category, amount in euros (`12,50`), date and an
  optional note (after two characters it suggests earlier notes of the same
  category), and up to 3 **tags** such as `holiday` or `kids`. Type a tag and press
  Enter (or tap "+ Add"), or tap one of the tags used before, shown under the field.
  Tags are saved in lower case; a comma or `|` is not allowed and a tag has at most
  24 characters. Tap the x on a chip, or Backspace in an empty field, to remove one.
  Tags are shown under the movement in the list. They reach the server (and its web
  page) once it is updated to a version that supports them; until then they stay on
  the phone and are sent as soon as the server can take them.
- The home screen shows where the month went: the month picker, the Expenses and
  Incomes tabs, a pie chart and one line per category with its amount and share.
  Tap a category to list only its movements. The list icon (or **Movements** in the
  menu) opens every movement of the month, where one can be edited or deleted, and
  filtered by category and by tag (the Filter button; a movement is listed when it has
  any of the chosen tags). The
  menu button opens every page. The phone's back button returns along the pages
  visited (up to the last 30); a form returns to the page that opened it. With nothing left
  to go back to it shows "Press back again to exit", and pressing it again within two
  seconds leaves the app.
- The overview compares the month with the previous one, in a line under the balance
  and under each category. The list under the chart shows every active category,
  with 0,00 € when unused, so a category that dropped to nothing still explains the
  change in the total.

## Recurring (menu)

A movement that repeats (the rent, a subscription, a salary), once, every month or
every year, from its first date. The app creates each one on its date, when it opens
or comes back to the foreground, and catches up on missed dates. They are ordinary
movements marked "Recurring", with a notice on the home screen. One can have an end
date, be paused, or be set not to create automatically (for a bill whose amount
changes): its dates then wait in a **To confirm** section on the Movements page until
added with the amount, or skipped. It can have up to 3 tags, which every movement it
creates starts with (change them on a movement later if needed; movements already
created keep theirs). Recurring movements stay on the phone; the
movements they create sync like any other.

## Categories (menu)

Switch off the ones you do not use and set an optional monthly limit on expenses.
Each expense category shows its limit on its line ("No limit" until one is set); tap
it to type the amount, and leave the field or press Enter to keep it. This stays on
the phone and is never sent. On the overview a category with a limit shows a bar; once
the limit is passed the bar grows to what was spent, with a tick where the limit was, so
a small excess and a big one look different (with amounts hidden the bar just stays full).

## Graphs (menu)

- **Months of a year** or **year by year**: income and expenses, with the balance as
  a third bar that hangs below the line when the period lost money. The monthly view
  can show a calendar year or the last 12 months. Months before your first movement
  are not shown or averaged. Tapping a month marks it, and "Open month" shows it on
  the overview.
- For a calendar year, the year by category (chart and list) too. Tapping a category
  opens it in the **Category** tab: its amount per month, how each month compares
  with the one before, the total and the average.

## Goals (menu, once connected)

The savings goals of the whole household, read from the server: totals and graphs,
no movement lists.

- **Goals** tab: the money in the goals against the targets, free money, the monthly
  amount, where the money is, and the goals with their pace against an even plan.
  Each goal shows its **balance** (green above zero, red below), its target and what
  is planned per month. A goal is a virtual account that is spent down, so the balance
  is what is left, not what was saved. Account chips appear only when there is more
  than one account. Tapping a goal shows its balance month by month.
- A goal whose spending went over its target shows a warning, since the account may
  not have enough left for the other goals.
- **Completed** goals are listed under their own heading with their closing balance
  and target; tap one to see its balance chart up to the closing. A goal is completed by hand in the household's data, never by the app.
- **Money over time** tab: what is free to assign each month, and the month the plan
  first runs short.
- The last read is kept on the phone and shown at once, with when it was read, if the
  server cannot be reached.

## Savings, investments, credits and insurance (menu, once connected)

Under **Accounts** in the menu, read from the server and read-only; the last read is
kept and shown with when it was read. Everyone sees every account.

- **Savings** and **Investments** group the accounts by owner: yours and the
  household's are open, each other person's is closed until tapped. Savings show the
  balance; investments show what was added, the value and the return.
- **Credits** show what was paid, the expected day of the month and a "not recorded"
  tag when this month's payment is missing. A credit that insurance policies name also
  shows its **real cost**: what was paid on it plus the insurance paid on those policies.
- **Insurance** lists the household's policies, active ones first, with the kind,
  insurer, the credit it is linked to, what was paid and the last payment month. It
  is not shown when the server does not run insurance.
- These accounts are filled in from the expense form: for a category the server marks
  for it, **Where did it go?** asks for the savings or investment account, the credit
  (principal and interest) or the insurance **Policy** the money paid. Leave it empty
  and add it later; the movement is saved either way.

## Budget (menu, once connected)

Under **Household** in the menu, with Goals: how the household spent a month by
budget group, read from the server.

- **Spent** tab: a donut of each group's spending, with the leftover in grey, and
  one line per group with its share of the income and its amount.
- **Plan vs actual** tab: each group's spending against its share of the income.
  A month without income has no plan, and the Spent tab then shows shares of what
  was spent.
- Like the goals, the last read is kept and shown with when it was read, and it is
  removed when the phone disconnects.

## Widgets and reminders

- **Widgets**: quick-add, monthly totals, goals and your account balance, on the home screen. See
  [widgets.md](widgets.md).
- **Reminders** (Settings, off by default): month end, recurring movements that ask
  first, and automatic ones created. See [notifications.md](notifications.md).

## Settings

Language (English or Portuguese, following the phone by default), theme (light or
dark), accent colour (green, blue, purple or pink), **Hide amounts**, reminders, and
the sync to the server.

## Sync to the server

Optional, in Settings. On the server run `household-app device add <user> <name>`: it
prints a one-time code. In the app type it and press **Connect**; the server's
address is part of the build (see [the sync design](design/sync.md)). The
app takes your name from the server and sends every movement on the phone. After
that, movements are sent when the app opens or returns to the foreground, after each
save, and with **Sync now**. If the server is off nothing is lost: changes wait and
the next open, save or **Sync now** sends them. A movement the server refuses is
counted as "not accepted" with its reason. If the server revokes the phone, the app
asks to connect again. **Disconnect** forgets the server; unsent changes stay.
