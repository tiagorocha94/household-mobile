# Home-screen widgets

Native Android widgets for quick-add, monthly totals, goals and account balance.
They work offline, request no permission, never create data and follow the app’s
theme, accent and language. Product decisions are in [design.md](design.md).

## Quick-add (Cashflow)

- A 2×1 widget with the **Cashflow** title above two buttons, **Expense** and
  **Income**. Each opens the movement form for that direction, whether the app is
  closed or already open.
- Centred vertically, so it looks right on launchers whose rows are taller or
  shorter than it needs (about 96dp). A tap on the title opens the app.
- It can be resized. **One column wide** it becomes a tall strip: the two buttons stacked,
  a big plus over each word, no title (icons only when it is also one row high).
  **Two rows high** it stacks the buttons under the title. The layout follows the size the
  launcher reports (`QuickAddWidgetProvider.layoutFor`); the taps are the same.

## Monthly totals (Cashflow totals)

- A 4×2 widget with, from top to bottom: the title and the current month's name
  (in the accent colour); two cards, **Expenses** and **Incomes**, each with the
  month's total and a plus icon; and the **Balance** (income minus expenses).
- The balance is green for a gain, red for a loss and the plain text colour for zero
  or hidden amounts. The app sends this sign (`balanceSign`) with the totals.
- A tap on a card opens the add form for it. A tap on the title, the month or the
  balance opens the app as it was.
- Amounts shrink (22sp down to 14sp) instead of ending in "…" (Android 8 and later; on Android 7 they keep one size and may end in "…").
- A line under the balance compares the spending with the same days of the month before
  ("86,00 € less spent than 1–16 Oct"), worked out by the app like the overview's
  comparison and sent with the totals. It is left out when nothing was spent before, and
  while amounts are hidden.
- It can be dragged lower: **one row high** it is a compact strip with the month, the
  balance and two small plus buttons (`TotalsWidgetProvider.layoutFor`).
- The shortcuts keep working while amounts are hidden.

## Goals (Cashflow goals)

- The total balance of the goals at the top, then every active goal as a row (name,
  balance / target, a bar, "Ends Jun 2027"); the goal that ends first leads. No
  percentages: the bars say how far each goal is.
- A line at the bottom says how old the read is ("Updated 2 days ago"); from 7 days it
  says "Open Goals to update" instead. The widget counts the days itself
  (`AccountNote.goalsFooter`), so it stays right while the app is closed.
- It can be dragged taller or wider; a small size shows the first rows and the list
  **scrolls** for the rest. Tapping a row or the header opens Goals (when the phone
  is connected; otherwise the app just opens).
- Widgets cannot reach the server, so the app hands over the last goals it read
  (`src/lib/widget-goals.ts`, `createWidgetGoalsSync`): at start, after each read on
  the Goals page, when **Hide amounts** changes and on connect or disconnect. It
  follows the app's theme, accent and language and works offline.
- Bars and end months stay visible while amounts are hidden. Before anything was read,
  after disconnecting, or with no active goal, the widget says what to do instead of an
  empty list.
- Android: `GoalsListWidgetProvider` (header, tap template) and `GoalsListService`
  (Android's list widget, fed row by row from the JSON the plugin stored). Row bars
  are small pictures (`GoalsBar`) so the accent applies on every Android version and
  many rows stay light for the launcher.

## Hide amounts

- **Hide amounts** (Settings) replaces the amounts on the totals, goals and account
  widgets with "Hidden" ("Oculto"). Quick-add has no amounts.
- While it is on, each of those widgets shows a small **eye** in its top corner. Tapping it shows that widget's real amounts for about 12 seconds, then they are
  hidden again; the eye turns to "eye off", and tapping that hides them at once.
- Each widget is revealed on its own. A new read from the app hides it again.
- The app sends the real amounts along with the hidden ones (they are kept on the phone,
  as the shown ones always were); the widget only decides which to draw. The hide-again
  moment is an alarm Android may run a little late (no exact-alarm permission is asked).
  It is for a glance at the screen with other people nearby, not protection from someone
  holding the unlocked phone.
- Android: `WidgetReveal` (the tap, the alarm), and each provider's `onReceive`.
- What the app sends, and when, is set up in `src/lib/widget-sync.svelte.ts`; the balance it
  follows is `src/lib/account-state.svelte.ts`.

## In my account (Cashflow account)

- A 2×1 widget with your own balance, the same figure as the pinned line in the app: the
  last balance read from the server, plus the new movements still waiting to be sent.
- Under the amount, one note: **may differ** (an edit or delete is waiting), **N unsent**
  (with an "est." badge), or how old the figure is ("Updated today", "Updated yesterday",
  "Updated N days ago"). The age is counted by the widget, so it stays right across days
  while the app is closed.
- Before the phone is connected it shows "—" and "Connect the phone in the app"; with no
  balance yet, "—" and "No balance yet".
- A tap opens the app. The app sends the figure (`src/lib/widget-account.ts`,
  `syncWidgetAccount`) after start-up, after each read or change of the balance, and when
  Hide amounts, the language or the connection changes. Android: `AccountWidgetProvider`,
  `AccountNote`.

## Where the totals come from

- The monthly totals widget cannot read the database: the app sends the totals after start-up,
  when it comes to the foreground, and after every change to a movement
  (`src/lib/native-sync.ts`, `createWidgetTotalsSync`).
- The app also sends **the month the amounts are for**. When the phone's month is a
  different one (the 1st came and the app was not opened), the widget shows "—"
  for all three amounts under the new month's name, instead of last month's
  figures, and the line under the balance says "Open the app to update". It redraws on a date, time or time-zone change, and the amounts come
  back as soon as the app is opened.
- Before the app has ever sent anything (a new install) the amounts also show "—".

## How it is built

- **Web** (`src/lib/widget-action.ts`, `widget-totals.ts`, `widget-bridge.ts`,
  `native-sync.ts`): reads the `cashflow://widget/add-expense|add-income` links,
  formats the totals and sends them to the phone. Does nothing in a browser.
- **Android** (`QuickAddWidgetProvider`, `TotalsWidgetProvider`,
  `GoalsListWidgetProvider`, `AccountWidgetProvider`, `CashflowWidgetPlugin`, `WidgetPalette`, `WidgetText`,
  the `widget_*` layouts): the plugin stores what
  the app sends in SharedPreferences and redraws; the providers build the views.
- **Colours** live in `WidgetPalette.java`. A test fails if an accent or the
  money colours differ from `src/app.css`, if any text is below 4.5:1 contrast on
  its background in either theme, or if a drawable in `res/drawable` uses other
  numbers than the palette.

## Phone checks

These visual and launcher behaviors cannot be tested reliably in a browser:

- Add every widget and confirm its taps, theme, accent, language and offline
  behavior.
- **Quick-add:** verify the 2×1 layout; open each form with the app closed and
  open; resize to one column and two rows; check that nothing is cut off.
- **Monthly totals:** verify totals after add, edit and delete; gain/loss colour;
  last-month comparison; hidden amounts; the compact one-row layout; stale
  amounts after the month changes; and shrinking rather than truncating long
  amounts.
- **Reveal eye:** while amounts are hidden, reveal each widget independently;
  confirm it hides after about 12 seconds and immediately when tapped again.
- **Account:** verify the server balance, offline unsent estimate, stale note,
  hidden state, disconnected state and Overview link.
- **Goals:** after reading Goals once, verify totals, end months, age, the
  seven-day refresh prompt, resizing, scrolling, long names, hidden amounts,
  disconnect behavior and links.

Test these on a real launcher at large font sizes. HTML cannot accurately
reproduce launcher sizing or text behavior.
