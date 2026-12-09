# Design decisions

The decisions behind the app, so they are not lost. Changing one is a product
decision, not an implementation detail.

| Topic | Decision |
|-------|----------|
| Platform | Android only, installed by hand as an APK. Declares only `INTERNET` and `ACCESS_NETWORK_STATE` (sync), `POST_NOTIFICATIONS` (local reminders, requested at runtime only after opt-in) and `RECEIVE_BOOT_COMPLETED` (sets the reminders' alarms again after a restart); none of the last two permits network access. CI fails if the APK declares anything else, and a test checks that nothing but the sync module makes network calls. |
| Stack | Svelte 5 (runes), TypeScript, Vite, Vitest, Prettier, packaged with Capacitor. |
| Storage | Behind a `Storage` interface. SQLite on the phone (`@capacitor-community/sqlite`), in memory in tests and in the browser. A shared contract test runs against both. Schema changes are new migrations; shipped ones are never edited. |
| One APK for everyone | The app never asks for a name. The person's name is the username the server gives when the phone is enrolled (lowercase letters, digits, `-` and `_`, starting with a letter, 1 to 32 characters). It is kept while connected, shown in the header and in the Sync section even offline, and removed on disconnect. A name stored by an older version (typed by hand, no enrolment) is removed at start. |
| The name is not on movements | It is applied by the server through the device token, so changing it affects nothing already sent. The app cannot check household-webapp's `users.csv`. |
| Money | Typed in euros (`12,50` or `12.50`, at most two decimals, greater than zero), stored as integer cents, parsed from text, never floating point. |
| Movement | id, date (default today, local time), category (required), amount, optional note. Can be edited and deleted. While a note is typed, earlier notes of the same category that contain what was typed are suggested, from the second character (accents and case ignored, the ones that start with it first, newest first, at most 5). |
| Categories | A fixed list in `src/lib/categories.ts`: name (exactly as in household-webapp), direction, Lucide icon, colour. No editing in the app. Names must be unique, as the server rejects duplicates. The server's optional category `role` (savings, investments, credits, goals, insurance) lives in its CSV; the app does not read it from the server but repeats it in code (`role` in `categories.ts`) for savings, goals, investments, credits and insurance, to decide which detail an expense can carry, and never sends it. For goals the detail is only the goal account the money was deposited into. The two copies must be kept equal by hand. |
| Per-phone choices | Each phone can switch a category off (it leaves the add form; its movements stay visible) and set a monthly limit on expense categories (shown on the category's line and typed in place). Stored in the settings table, never sent. |
| Month arrows | On the overview and the movements list the arrows stop one month before the oldest month with a movement and one month after the latest (future movements count), and the current month is always inside. With no movements only the month before and the month after the current one can be reached. To add older data, fill the earliest month and move back from it. The budget page follows the months the server has. |
| Comparison | The overview compares the month shown with the one before. A month still running is compared with the same days of the previous month (days 1 to today; the last day of a shorter previous month is the limit), a finished month with the whole previous month, and a month that has not started is not compared. The overview gives, under the balance, the compared days once ("vs 1–7 Oct") and for expenses and incomes the change in euros with its percentage ("+46,20 € (+6 %)"), side by side; each category row says "+12,00 € vs 1–7 Oct", "same as Oct" or "new this month". Green is better (less expenses, more income), red is worse. With `hideAmounts` on the euro differences are replaced by percentages, in the rows and in that summary. A category with nothing in the compared days and nothing before says nothing. |
| Amount visibility | The phone-local `hideAmounts` setting hides currency amounts on the overview and is the source of truth for home-screen widgets. On the overview a hidden amount is drawn as a blurred made-up figure (`Amount`, `888,88 €`), never the real one blurred, so the real amount is not in the page for text selection, screen readers or copies; screen readers say "Hidden". Sentences and widgets, which cannot blur, keep the word "Hidden". It does not change stored data or sync; the Movements page always shows amounts. Category proportions and limit progress remain visible. |
| Language | English or Portuguese (Portugal): the phone's language decides (the first Portuguese or English entry wins, English if none) unless Settings forces one; the choice stays on the phone and applies without a restart. Texts are plain dictionaries in `src/lib/i18n`, no library. Category names are translated for display only (`category-names.ts`): the stored and sent name is always the English one, because it must match household-webapp. Euros are always formatted as in Portugal. |
| Theme | Light or dark, the phone's by default; Settings can force one (key `theme`, never sent). The dark colours are the tokens under `:root[data-theme='dark']` in `src/app.css`. |
| Accent colour | Green (default), blue, purple or pink, chosen in Settings (key `accent`, never sent), with a light and a dark value under `[data-accent]` in `src/app.css`. `src/lib/theme.test.ts` checks each reaches 4.5:1 on both backgrounds, so a new accent must pass it too. |
| Widgets | Native Android widgets (quick-add, monthly totals, goals), offline, asking for no permission, following the app's theme, accent and language; `hideAmounts` applies to the amounts. See [widgets.md](widgets.md). |
| App lock | Off by default, one switch in Settings (Security, phone app only). When on, the app asks for the phone's own screen lock once when it opens from closed (not when returning from the background), and shows nothing before that. It uses Android's confirm-credential prompt, so the app keeps no PIN and needs no permission or library; turning it on asks once to prove it works, and the switch is disabled while the phone has no screen lock. A phone that loses its screen lock opens the app unlocked rather than locking the person out. Widgets and notifications are outside the lock (Hide amounts covers the widgets). |
| Notifications | Local, offline and opt-in: no server, no amounts in the text, no exact alarms; Android's permission is asked only when the person turns them on. See [notifications.md](notifications.md). |
| Icons | [Lucide](https://lucide.dev) through `src/lib/icons.ts` only, named in kebab-case. No emojis. The pages both apps have use the same icon in household-webapp's web menu (Savings: vault, Credits: landmark, Goals: target, Investments: trending-up); Budget is the wallet. |

## More decisions

| Page | What is in it |
|------|---------------|
| [Sync to household-app](design/sync.md) | Movements going to the server, the outbox, enrolment and failures |
| [Cashflow pages](design/cashflow.md) | Where the money went, hiding amounts, the simplified view, recurring movements |
| [Pages that read from the server](design/server-pages.md) | Savings, investments, credits, insurance, goals, budget and the account balance |

## Data model

```text
movements   id, sync_id (UUID, unique), date 'YYYY-MM-DD', category, amount_cents > 0,
            note NULL, synced_at NULL, recurring_id NULL, created_at, updated_at
recurring   id, category, amount_cents NULL or > 0 (NULL only when auto = 0), note NULL,
            frequency 'monthly'|'yearly', start_date, next_due, end_date NULL,
            active 0|1, auto 0|1, created_at, updated_at   (never sent)
pending_recurring  id, recurring_id, due_date, created_at, unique (recurring_id, due_date)
            (a date of an auto = 0 recurring movement waiting to be confirmed; never sent)
sync_outbox seq, sync_id (unique: one row per movement), op 'upsert'|'delete',
            version, attempted, status 'pending'|'attention', reason NULL, queued_at
settings    key, value   (the person's name; category_prefs as one JSON value;
            category_order, this phone's order of the categories, a JSON list of names;
            sync.server, sync.enabled and sync.lastAt for syncing; sync.token is
            kept empty here, the token lives in the Keystore)
```

The month of a movement is `SUBSTR(date, 1, 7)` and is never stored twice. The
direction comes from the category.
