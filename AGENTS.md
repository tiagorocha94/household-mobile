# AGENTS.md

Guidance for AI agents (and humans) working on household-mobile: an offline
Android app that records a person's expenses and incomes and syncs them to
[household-webapp](https://github.com/tiagorocha94/household-webapp).

## Read first

- [README.md](README.md): what the repo is, the commands and the index of the docs
- [docs/design.md](docs/design.md): the decisions behind the app and its data model; its pages are in docs/design/
- [docs/backlog.md](docs/backlog.md): ideas that are **not** in scope yet

## Related repository: household-webapp (the server)

This repo is one half of a pair. Features and contracts must stay aligned with
the other half. (The server repo was once private and called `household-app`;
it is now the public `household-webapp`. Its binary and CLI keep the name
`household-app`.)

| | household-mobile (this repo) | household-webapp |
|---|---|---|
| Role | Android app for everyday entry: expenses and incomes, recurring movements, categories, limits, widgets, reminders | Stores all household data for every user: cashflow, goals, savings, investments, credits, insurance, budget groups |
| Users | One person per phone, one device each | Several people in one household |
| Data | Offline first, SQLite on the phone; sends movements one way | Source of truth; owns users, devices, budget groups, goals and accounts |
| Link | `src/lib/sync/` is the only network code | Sync API (`syncApi: 1`), device tokens, `/api/v1/info` |

Where the two meet:

- **Sync protocol:** defined by the server repo (`docs/modules/cashflow/sync.md`
  and its OpenAPI file). Here it is implemented only in `src/lib/sync/`.
- **Enrolment:** `household-app device add <user> <name>` prints a one-time
  code. The server gives the username, which becomes the person's name in the app.
- **Reads from the server:** goals, budget by group, own account balance,
  savings, investments, credits and insurance (goal accounts too, for the Objectives detail). Allowed paths are in `READ_PREFIXES`
  (`src/lib/sync/transport.ts`). Decisions are in the server's ADRs 011, 012,
  015, 018, 019, 021, 022, 024 and 025.
- **Tags:** a movement (and a recurring one) carries up to 3 tags, sent in the
  sync `tags` field only when `/info` lists `tags` in `features` (ADR 025); the
  rules are in `src/lib/tags.ts` and must equal the server's `NormalizeTags`.
  The phone never reads tags back; the web report by tag is server-side only.
- **Shared identifiers:** category names must match the server's
  `cashflow_categories.csv` exactly; budget group names come from
  `budget_groups.csv`; the modules the server runs are reported in `/info`.

Rules for work that touches both:

1. **Always pull the latest before making changes** (the latest `main`, then
   branch from it), here and in the other repo when it is approved. Changes may be
   made elsewhere at almost the same time.
2. A new feature or changed contract (sync fields, endpoints, category names or
   roles, the `syncApi` version) is planned for both repos together. Say what
   the other repo needs before starting, and keep the order of changes safe for
   phones that are already installed.
3. Never change the sync protocol here alone.
4. Work in the other repo (reading, proposing or changing anything) only with
   the human's explicit approval each time. Say which repo and files, and why.
5. If a request seems to need a server change, stop and report it instead of
   working around it.

## How to work

1. Work in small steps, in the order the human agrees.
2. **Pull the latest `main` first**, then work on a branch named `type/short-topic`
   (for example `feat/limit-warning`). `main` only changes through a pull request;
   never push to it directly. See [docs/workflow.md](docs/workflow.md).
3. **Commits** use conventional-commit messages and are atomic. The pull request
   is squash merged, so its title becomes the commit on `main` and follows the same
   format. Keep a pull request to one unit of work with its tests and docs, going through the
   [documentation checklist](docs/workflow.md#documentation-checklist).
4. A human reviews and merges every pull request. After the agreed checks pass,
   open the pull request and stop: do not merge it. Fix anything red in the same
   pull request.
5. If a check cannot run in your environment (an Android build, a device), say
   so plainly in the pull request. Never call a step verified when it was not.
6. If a step cannot be done as written, stop and tell the human the specific
   file, constraint and error. Do not drop a requirement to make a step pass.
   Any problem discovered during implementation (a constraint that does not
   hold, a test that reveals a wrong assumption, a library that does not behave
   as described) is raised with a human before working around it. Prefer
   stopping and asking over silently deviating.

### What an agent can and cannot check

The pipeline also runs the browser flow tests in `e2e/` (Playwright, a
phone-sized Chromium, in-memory storage). They use the English texts and
role/label selectors; when a screen or text changes, update the flow that
covers it, and add one for a new flow. To run them on a machine that already has
Chromium, set `PW_CHROMIUM_PATH` to it, then `npm run e2e` (the sandbox has
one at `/opt/pw-browsers/chromium`; elsewhere, `npx playwright install chromium`).

A cloud sandbox usually cannot build an Android APK (the Android SDK and Gradle
downloads are blocked or missing) and has no phone. It can run everything in
the web layer: unit tests, type checks, formatting, the web build, and the UI
in a browser with in-memory storage. So all logic lives in plain TypeScript
behind a storage interface. The Android build is verified by a manually started
or version-tagged CI run and by the human installing the APK. Steps say which
checks need the human.

## Rules

- **Offline first.** The app must work fully in airplane mode, and being offline
  never blocks using it, and nothing waits for the network. The only network
  code is `src/lib/sync/client.ts` (a test fails if any other file reaches the
  network). The permissions are the few listed in
  [docs/design.md](docs/design.md) and CI checks the exact set. Analytics, remote
  fonts and remote scripts stay forbidden.
- **Money is integer cents** everywhere. Euros appear only in input and display.
  Parse typed amounts from text; never use floating point for money.
- **Server contract.** The sync protocol is defined by household-webapp
  (`docs/modules/cashflow/sync.md` and its OpenAPI file); `src/lib/sync/` is
  the only implementation here. Change it only together with the server.
- **Structure.** Logic lives in `src/lib/` as pure functions with a `*.test.ts`
  next to them. Components stay thin. Storage sits behind the `Storage`
  interface (SQLite on the phone, in-memory in tests and the browser).
- **Icons** are [Lucide](https://lucide.dev) icons, referenced by their Lucide
  name (for example `shopping-cart`) and rendered only through the icon
  registry in `src/lib/icons.ts`. No emojis as icons. The names are meant to
  stay the same in household-webapp later.
- **Screens** handle loading, empty and error states.
- **UI language** is English or Portuguese (Portugal): the phone's language by
  default (Portuguese when the phone is set to it, otherwise English), or the
  choice made in Settings.
  Every user-facing text lives in `src/lib/i18n/en.ts` and `pt.ts` (same keys;
  a test checks it) and is shown with `t()`; never write a text into a
  component. Euros are always formatted for Portuguese readers (`1 234,56 €`),
  like household-webapp. Category names are identifiers that must match household-webapp: store, compare and send the English name, and show it with `categoryLabel()` (Portuguese names live in `src/lib/i18n/category-names.ts`).
- **Dependencies** are few on purpose. Approved: `svelte`, `vite`, `vitest`,
  `typescript`, `prettier`, `svelte-check`, `@capacitor/core`,
  `@capacitor/cli`, `@capacitor/android`, `@capacitor/app` (the Android back button),
  `@aparajita/capacitor-secure-storage` (the device token, in the Android Keystore),
  `@capacitor-community/sqlite`, `@playwright/test` (browser flow tests,
  development only), `@lucide/svelte`
  (pinned to an exact version), and `@capacitor/assets` (development only,
  for the launcher icon). Anything else needs a human's approval first. The pie
  chart is drawn by hand as SVG.
- **Version.** `package.json` is the only place the version is written; the
  Android `versionName` and the label in the app follow it. Never write it
  anywhere else. Releases are made as described in `docs/releasing.md` (a version pull request,
  then the tag `vX.Y.Z`), and only when a human asks for one.
- **Formatting** is Prettier (`npm run format`).

## Do not

- Add features from [docs/backlog.md](docs/backlog.md) before they are planned.
- Add editing of the categories themselves (names, icons, colours are fixed in code), accounts or a server of its own. Only each phone's limit and on/off choice per category is editable.
- Push to `main` directly: every change goes through a pull request.
- Add dependencies beyond the approved list without discussion.
