# household-mobile

A small Android app for recording your own expenses and incomes on your phone. It
works fully offline, and can send your movements to your own
[household-webapp](https://github.com/tiagorocha94/household-webapp) server whenever it
can be reached.

- Built for the people of one household and installed by hand as an APK, not
  published in any store.
- Data stays on the phone first. There is no account: sync is optional and uses a
  one-time code from your server.
- English and Portuguese (Portugal), light and dark, with a choice of accent colour.
- Stack: Svelte 5, TypeScript and Vite, packaged for Android with Capacitor.

## What it does

Movements and a monthly overview with comparisons, recurring movements, categories
with limits, graphs, the household's savings goals and budget by group read from the server, home-screen
widgets and local reminders. [docs/using.md](docs/using.md) has the tour.

## Quickstart

**Use it:** manually start the `ci` workflow and download its development APK,
or download a versioned APK from a GitHub release, then install it on the phone
as described in [docs/install.md](docs/install.md). Optionally connect it to
your server in Settings ([docs/using.md](docs/using.md#sync-to-the-server)).

**Develop it:**

```bash
npm ci               # install dependencies
npm run dev          # run in the browser with in-memory data
npm run check        # type check
npm test             # unit tests
npm run e2e          # browser flow tests (builds the app; needs Chromium, see e2e/)
npm run format:check # formatting
npm run build        # production web build
```

## Documentation

| Document | What is in it |
| --- | --- |
| [AGENTS.md](AGENTS.md) | How to work on this repo (read first if you are an AI agent) |
| [docs/using.md](docs/using.md) | A tour of the app |
| [docs/design.md](docs/design.md) | The decisions behind the app and its data model, with pages for sync, cashflow and server pages |
| [docs/widgets.md](docs/widgets.md) | The home-screen widgets |
| [docs/notifications.md](docs/notifications.md) | The local reminders |
| [docs/install.md](docs/install.md) | Signing key, getting and installing the APK, what to check on a phone |
| [docs/workflow.md](docs/workflow.md) | Branches, commits and pull requests |
| [docs/releasing.md](docs/releasing.md) | The version and how to publish a release |
| [docs/backlog.md](docs/backlog.md) | Ideas for later versions |
