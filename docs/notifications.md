# Notifications

Local reminders work offline, never sync or use a server, and never show an
amount, note or category name. Product decisions are in
[design.md](design.md).

## Behaviour

- **Opt-in.** Off by default; one switch in Settings turns them on. Android's
  notification permission is asked only then. If it is denied the switch stays
  off and the app works as before; it is not asked again unless the person tries
  to turn the switch on again.
- **Time.** Reminders are meant for about 12:00 local time on their date, with
  `setAndAllowWhileIdle`: Android may deliver later. There is no time setting and
  no exact-alarm access. They use a high-importance channel, so a banner appears.
- **Month end.** One general reminder on the last day of each month, asking to
  check that the month's expenses and incomes are recorded. Tapping it opens
  the app. If the day was missed, nothing is sent late: the next month is
  scheduled.
- **Recurring movements that ask first.** Each active one gets its own reminder
  on its due date (never grouped: each needs its own decision), scheduled from
  the recurring rule before the row to confirm exists, and kept if the row was
  already created that day. Tapping opens that exact movement to confirm, once
  the app has created what is due.
- **Recurring movements created automatically.** They are only created when the
  app opens or returns to the foreground, so nothing is scheduled. After that,
  one notice per movement date says how many were created; tapping it opens that
  date's month on Movements with the Recurring filter on.
- **Where the money went.** Two kinds, both from when the movements were first saved
  (not their date), looking back 60 days, and linked to the app by `cashflow://reminder/...`:
  - One summary, "Details missing", 3 days after the oldest movement that still has details
    missing; tapping opens that movement's month on Movements. While something is still missing it
    comes again 3 days after the last one was due (a date that passed is taken as sent), never
    earlier than tomorrow, and nothing is replayed after a long absence. It stops when nothing is
    missing.
  - One "Add the value now" per savings or investments deposit saved without the value of the
    account now, 5 days after it was saved (at most the 10 soonest); tapping opens that movement.
    One whose day has passed is not replayed.
  They are sent to the phone as a list that replaces the previous one
  (`syncDatedReminders`; `src/lib/notifications/detail-reminders.ts`), whenever the pending
  reminders are.
- **Posted notifications stay.** Reconciling the schedule cancels alarms that
  are no longer needed but never removes a notification already in the shade;
  tapping or dismissing it is the person's choice. Turning the switch off
  cancels everything not yet posted.
- **Reconciling.** The schedule is rebuilt on app open and resume, when a
  recurring movement is confirmed, skipped, paused, edited or deleted, and when
  the date or time zone changes. Android forgets alarms on a restart and on an
  app update, so a receiver (`RECEIVE_BOOT_COMPLETED`, which asks nothing of the
  person) rebuilds them from what the app last sent; opening the app does too.
- **Missed ones are not replayed.** A reminder whose date passes while the switch
  is off or the app is force-stopped does not come late; the normal catch-up still
  creates what is due. Some phone makers also stop the alarms of apps closed for
  days: if reminders stop, allow Household to run in the background in the phone's
  battery settings.
- **Not included.** Category-limit notifications, quiet hours, exact alarms,
  network access. If the app closes after creating automatic movements but before
  posting their notice, the notice is lost (there is no durable queue); add one
  only if that matters.

## Texts

They live in `src/lib/i18n/en.ts` and `pt.ts` (`notifications.*`). The notification
uses the app's monochrome house mark and green accent, and is private on the lock
screen.

## Phone checks

- Turn reminders on. Confirm Android asks only then; denial leaves the switch
  off, while approval survives an app restart.
- Verify the month-end reminder is scheduled near noon on the final day,
  disabling reminders cancels it, and a restart or update rebuilds it.
- For a recurring movement that asks first, verify the reminder opens that
  exact item and is cancelled by confirming, skipping, pausing or deleting it.
- For automatically created movements, verify one notification reports the
  count for a date and opens that month with the Recurring filter active.
  
## How it is built

- **Web** (`src/lib/notifications/`, `src/lib/native-sync.ts`): the switch is
  saved with the other preferences; pure functions work out which reminders are
  needed (`pending-schedules.ts`), group automatic movements by date
  (`automatic-groups.ts`) and read the links a tapped notification opens
  (`pending-link.ts`, `automatic-link.ts`). `native-sync.ts` sends the result to
  the phone and does nothing in a browser.
- **Android** (`CashflowNotificationsPlugin`, `CashflowNotificationReceiver`,
  `NotificationPresenter`, `MonthEndSchedule`, `PendingSchedule`): the plugin
  receives the requests, the receiver sets alarms and rebuilds the schedule
  after an alarm or a date change, and the presenter builds and posts the
  notification. The date maths is unit-tested in
  `NotificationScheduleTest`.
