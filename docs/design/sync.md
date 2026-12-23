# Sync to household-app

Part of the [design decisions](../design.md).

The server side is decided in household-webapp's
[ADR 011](https://github.com/tiagorocha94/household-webapp/blob/main/docs/decisions/011-devices-write-cashflow-movements.md).
This app's side:

| Topic | Decision |
|-------|----------|
| Direction | Movements go one way, phone to server (the household's goals and budget are read back, see below). Each person's phone is the only writer of that person's movements, one device per person. |
| Offline | The app is complete without a server. Changes wait in an outbox and are sent when the server can be reached; a server or phone that is off loses nothing. Using the app never needs a login. |
| Identity | Every movement has a permanent `sync_id` (a UUID made on the phone). Movements that exist before the update get one, and all of them are sent. There is no cut-over date. |
| Outbox | One pending row per movement, written in the same transaction as the change: an add or edit is an `upsert`, a delete is a `delete`. Sending is idempotent and confirmed per operation. |
| When | When the app opens or returns to the foreground, after each save, and on a manual button. Not on a timer, not in the background, and no automatic retry after a failure. With nothing waiting to be sent it does not touch the network. |
| Login | A one-time code from the server enrols the device and returns a long-lived token, kept in Android's Keystore (`@aparajita/capacitor-secure-storage`: encrypted with a key that never leaves the Keystore), not in the database. A token an earlier version left in the database is moved there the first time it is read. If the Keystore cannot give it back (for example after restoring a backup on another phone) the app behaves as not connected and asks to connect again; the server's device record must then be revoked first, because each person has one active device. The server revokes it per device. |
| Network | Through the server's Tailscale address over HTTPS. The only network code is the sync module; `INTERNET` and `ACCESS_NETWORK_STATE` are the sync permissions. |
| Server address | Fixed at build time (`VITE_SYNC_SERVER`, set by CI from the repository variable `SYNC_SERVER`; it is not committed, and empty makes Settings ask for it). A build naming another server updates the stored address; a build without one leaves the stored address alone. |
| Failures | Network errors and server errors keep the changes queued until the next open, save or "Sync now"; a rejected movement is marked "needs attention" and does not block the others; a revoked token asks to enrol again. |
| Person name | On enrolment the app takes the server's username and keeps it while connected. |
| Screen | Settings, "Sync to household-app": the enrolment code to connect (and the server address only when the build has none); once connected, a status line (everything sent, N left while sending, the problem with "press Sync now when it is back", revoked, incompatible), the last sync time, the count and first reason of refused movements, Sync now, and Disconnect (asks first; unsent changes stay queued). Enrolling checks the server's protocol version before using the code. |
| Compatibility | Both repos speak `syncApi: 1` and the app checks it when it enrolls (`incompatible` in Settings otherwise). Within it, a new app works with an older server and a new server with an older app: a module the server does not run is hidden, and an endpoint it does not have yet (the insurance policies, on a server before 0.4.0) counts as having nothing. The table below says which server release a feature needs. |
| Modules | The server can run only some of its features (`modules` in its config: cashflow, goals, savings, credits, investments, insurance) and says which in `/api/v1/info`. The app keeps the list (setting `server.modules`, set when connecting, when a sync checks the server and when the app starts connected) and leaves out what is not there: the menu pages (Savings, Investments, Credits, Insurance, Goals), the "Where did it go?" section for a category whose module does not run (and so no "details missing" reminder), the details of a movement in the batch (the server would refuse them; the movement itself is sent), and the reads for those modules. The goals kept on the phone are dropped when the server does not run goals, so the Goals widgets stop showing them. Cashflow is never hidden. Until the server has said, or when it never says (an older server), everything shows. Disconnecting forgets the list. |
| Features | The server also lists its optional abilities as `features` in `/api/v1/info` (an older server lists none). The app keeps them (setting `server.features`, written whenever `/info` is read: when a sync checks the server and when the app starts connected) and uses an ability only when it is listed, because a server ignores a field it does not know and still answers ok. Today there is one, `tags` (household-webapp's ADR 025): a batch carries `tags` on every upsert, an empty list for a movement without tags (which removes them on the server), only to a server that lists it. The first time a server lists `tags` after not listing it, every movement that has tags is queued again so the tags that an older server ignored are sent; reading the answer again changes nothing. Disconnecting forgets the list. |

## Which server release an app release needs

Update this table with every release of either repo ([releasing.md](../releasing.md)).
The server's releases are in household-webapp's
[CHANGELOG](https://github.com/tiagorocha94/household-webapp/blob/main/CHANGELOG.md).

| household-mobile | household-webapp | What needs the newer server |
|---|---|---|
| 0.6.0 | 0.3.0 or newer | Everything the app did until then. |
| 0.7.0 | 0.4.0 for insurance, 0.3.0 for the rest | The Insurance page, the policy picker on an insurance expense and a credit's real cost need 0.4.0 (the `insurance` module and the category `role`). On an older server they are hidden and nothing else changes. |

The category names, directions and roles in `src/lib/categories.ts` must equal
household-webapp's. `npm run test:categories` compares them with the server's demo
household (the `categories` job in CI does it on every pull request); the real
household's `cashflow_categories.csv` is private and is kept equal by hand.
