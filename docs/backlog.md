# Backlog

Open ideas only. Nothing here is in scope until explicitly planned
([AGENTS.md](../AGENTS.md)). Completed device reads and account pages are
documented in [design.md](design.md), [server pages](design/server-pages.md) and household-webapp’s ADR 022.

## Product

- More than one device per person. Not needed now: each person has one phone, and
  cashflow data is only entered there.
- A review screen for movements the server rejected ("needs attention"), with the
  reason and a way to fix and resend. Only if real problems appear; none have so far.

## Quality

- Test migrations from every earlier schema version with realistic data, and consider
  an Android instrumented smoke test for what [install.md](install.md) checks by hand.
  Do it together with the closer documentation of the link to household-webapp (a
  compatibility table, and a check that the category list matches the server's CSV).

## Accessibility and appearance

- Test with TalkBack on a real phone, especially chart descriptions, switches
  and focus after navigation.
- Check the themed (monochrome) launcher icon and the splash screen on a real Android 13+
  phone; the themed layer is in place but has never been seen on a device.

## Decided against

- More home-screen widgets (most-used categories, categories near their limit, recurring
  waiting count): little benefit, the last would almost always show nothing. A scrolling
  recent-movements widget is also not wanted: it is heavier and exposes spending.
- A receipt photo on a movement, and reading expenses from photos: unreliable.
- Search, filter, templates and duplicate-movement shortcuts: not relevant.
- Local backup or export: the data reaches the server when it is added.
- Sending in the background or on a timer: not wanted.
- Two-way sync of movements and editing budgets or goals from the phone: cashflow is
  entered only on the phone by its owner, and the phone only reads the rest.
