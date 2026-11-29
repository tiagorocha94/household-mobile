# Browser flow tests

Playwright tests of the built app in a headless, phone-sized Chromium. A browser
has no SQLite plugin, so the app uses its in-memory storage and every test starts
from a clean app (first launch included). They run in the pipeline's `validate`
job and locally. On a manual or version-tagged run, `validate` passes before the
Android build starts:

```bash
npx playwright install chromium   # once, unless Chromium is already installed
npm run e2e                       # builds the app, serves it, runs the flows
PW_CHROMIUM_PATH=/path/to/chromium npm run e2e   # use an existing Chromium
```

- `helpers.ts`: open the app, use the menu, add a movement. Every test runs on a
  fixed day (`TEST_NOW`, 15 June 2026): `openApp` fixes the date the page sees, so
  the real date, midnight or a month end cannot change a result. A test that needs
  another day moves the clock itself (`page.clock.setSystemTime`).
- One `*.spec.ts` per area: home screen, movements, recurring movements (including
  pause, end date and the ones that ask first), note suggestions, categories,
  graphs, sync (against a mock server), language, theme and accent colour,
  layout at large fonts, navigation.

What they cannot check: SQLite, the Android back button, and the
phone's date picker. Those are checked by the human on the installed APK.