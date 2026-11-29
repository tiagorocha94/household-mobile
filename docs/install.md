# Building and installing the app

The app is installed by hand from an APK file. It is not published in any store
and works fully without an internet connection; the only network use is the
optional sync to your own server.

## 1. Create the release key (once)

Android installs an update over an existing app only when the new APK is signed
with the **same key** as the installed one. Otherwise it refuses, and the only
way forward is to uninstall the app, which **deletes its data**. So create one
key now, keep it forever, and let CI sign every build with it.

On any computer with Java installed (`keytool` comes with it):

```bash
keytool -genkeypair -v \
  -keystore cashflow-release.jks \
  -alias cashflow \
  -keyalg RSA -keysize 4096 -validity 36500
```

Choose a strong password and use the **same password for the keystore and the
key** (when `keytool` asks for the key password, press Enter to reuse it). The
other questions (name, organisation) can be anything.

**Back up `cashflow-release.jks` and its password in a password manager.** If
the key is lost, the app can still be reinstalled, but only after uninstalling
the old one, and only what the server already received would remain. Never commit the key
to the repository; `.gitignore` already excludes `*.jks` and `*.keystore`.

## 2. Add the key to GitHub as secrets (once)

Encode the key as text (it must be one line):

```bash
base64 -w0 cashflow-release.jks     # Linux
base64 -i cashflow-release.jks      # macOS
```

In the repository, open **Settings → Secrets and variables → Actions → New
repository secret** and add four secrets:

| Secret                       | Value                                  |
| ---------------------------- | -------------------------------------- |
| `CASHFLOW_KEYSTORE_BASE64`   | the output of the `base64` command     |
| `CASHFLOW_KEYSTORE_PASSWORD` | the password you chose                 |
| `CASHFLOW_KEY_ALIAS`         | `cashflow`                             |
| `CASHFLOW_KEY_PASSWORD`      | the same password again                |

Without these secrets CI still builds, but only a debug APK, which is signed
with a throwaway key and cannot be updated in place (the workflow prints a
warning).

## 3. Get the APK

An APK is built when the `ci` workflow is started manually or when a version
tag is pushed. An ordinary push to `main` runs the web checks and browser flow
tests without building or uploading an APK.

To build an APK from the current `main`:

1. Open the repository's **Actions** tab and select the `ci` workflow.
2. Select **Run workflow**, leave the branch as `main`, and start the run.
3. When its `android` job is green, open the run and download the
   `cashflow-apk` artifact (a zip containing `cashflow.apk`) within a day; a tagged build is kept
   for good as a GitHub release, not as an artifact.

The Android job fails if the APK declares any permission outside the approved
set (see [design.md](design.md)), and prints who signed it.

Each APK uses 1000 plus the workflow run number as its version code, so a newer manually
built or released APK installs over an older one and keeps the data. A manual
build from `main` is labelled `-dev+<commit>` in the app's menu and in Settings.
Versioned APKs are published as GitHub releases; see
[releasing.md](releasing.md).

## 4. Install it on the phone

1. Copy `cashflow.apk` to the phone (cable, cloud drive, or email to yourself).
2. Open it from the phone's file manager or browser. Android asks to allow
   installing apps from that source (the browser or file manager); allow it for
   this install.
3. Open **Household**. Afterwards the permission can be switched off again.

To update, install the newer APK the same way. Do not uninstall first: that
deletes the data.

## 5. What to check after installing

- The launcher icon and the name "Household" are right.
- The first launch opens straight on the home screen, with no name. After
  connecting to the server the name appears in the header and in Settings;
  disconnecting removes it. A name left by an older version is cleared.
- In airplane mode, the app opens and works.
- Add a movement, close the app completely (swipe it away) and open it again:
  the movement is still listed. The same after restarting the phone.
- The phone's back button goes from a page to the main page, and only then
  leaves the app.
- A newer APK installed over the old one keeps the data.
- `12,50` is stored as 12,50 €; `0`, `0,001` and `abc` are refused.
- Theme and colour (Settings): System, Light and Dark follow or override the
  phone, and each accent colour (green, blue, purple, pink) is readable in both.
- Hide amounts (Settings): on the overview each amount is a blurred figure, not the
  word "Hidden" (the balance, the chart centre, each category row, the account
  balance at the top); the layout does not jump when the eye shows them for a moment.
  Widgets still say "Hidden". With TalkBack on, the blurred figures read "Hidden".
- The overview's comparison: "vs 1–23 Oct" sits under "Balance", with expenses and
  incomes side by side as "+46,20 € (+6 %)"; with amounts hidden only the
  percentage shows; it fits at a very large font size.
- Run the [widget phone checks](widgets.md#phone-checks).
- Run the [notification phone checks](notifications.md#phone-checks).
- The date fields open the phone's date picker (movement form, and the first
  and end dates of a recurring movement).
- Recurring (menu): add one with a first date in the past and check the missed
  movements appear, marked "Recurring", with a notice on the overview. Pause it
  and give another an end date: neither creates anything. Add one with Create
  automatically off: the dates wait under "To confirm" on Movements (and in a
  notice on the overview) without changing any total; confirm one with an
  amount, skip another. Close and reopen the app: nothing is created twice.
- At a very large system font size, the Add forms and the lists stay inside the
  screen.
- Goals (needs your server): a completed goal is listed and can be tapped; its chart
  runs to the closing month and says what it closed with. The headline reads
  "Balance in goals".
- Goals, Budget and the accounts pages show an "Updated" line and **Refresh**; with
  the server off they keep the last data. A page with nothing to show uses the same
  icon as its menu entry.
- Movements: the filter, sort and recurring chips work, and an empty month says how
  to add one.
- Categories: each row shows its limit with a euro sign; reordering by dragging and
  with the keyboard works; nothing sticks out at a very large font size.
- Android 13 or later, with themed icons turned on: the launcher icon takes the
  theme colour. Check the splash screen in light and dark.
- With TalkBack on: chart descriptions are read, switches announce their state and
  focus moves sensibly after navigating.
- Sync (optional, needs your server; see [using.md](using.md#sync-to-the-server)): in Settings, type a
  code made with `household-app device add`, and Connect.
  The movements already on the phone appear on the server once each. Turn the
  server off, add a movement, turn it on and press **Sync now**: it arrives once.
  Nothing retries by itself while the server is off.

## Notes

- **Debugging on a phone** needs Android Studio or `adb`; see
  [Capacitor's Android guide](https://capacitorjs.com/docs/android). Not needed
  for normal use.
- **Backups:** Android may back up the app's data with the phone's own backup,
  which is separate from this app. Once synced, the server is the copy you keep.
