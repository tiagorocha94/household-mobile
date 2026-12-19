# Releasing

A release is a version tag. Pushing the tag builds the signed APK in CI and
publishes it, with generated notes, as a GitHub release. Until the app is
stable, manually started builds from `main` (the `cashflow-apk` artifact, see
[install.md](install.md)) are all that is needed; nothing here is required.

## Where the version lives

- **`package.json`** is the only place the version is written, as `MAJOR.MINOR.PATCH`.
- The Android `versionName` is read from it by `android/app/build.gradle`.
- The version shown in the app (the side menu and Settings) is the same value.
- A build that is not a release is labelled `-dev+<commit>` in all three, for
  example `0.2.0-dev+1a2b3c4`, so a test build is never mistaken for a release.
  A release shows the plain `0.2.0`.
- The Android **version code** is 1000 plus the CI run number (the base keeps it above
  the builds made before the project moved to this repository; never lower it). Every manually built or
  released APK therefore has a higher version code than the preceding APK, so
  it installs over the installed app and keeps its data. Manual and release
  APKs are built by the same `ci` workflow for this reason; do not move releases
  to a separate workflow, whose run numbers would start again from 1 and could
  not be installed over a newer build.

Pick the number by what changed: patch for fixes, minor for new features,
major for a change that needs the person to do something (for example a new
sync protocol version).

## Making a release

1. Make sure `main` is green on the commit to release, and that the table in
   [sync.md](design/sync.md#which-server-release-an-app-release-needs) has a row for
   this version and the server release it needs.
2. On a branch named `chore/prepare-vX.Y.Z`, move the version without tagging:

   ```
   npm version minor --no-git-tag-version   # or patch / major; edits package.json and the lockfile
   ```

   Commit it as `chore: prepare vX.Y.Z` and open a pull request into `main`.
3. After the pull request is merged, tag the squash-merge commit on `main` and push
   the tag. Nothing is published until the tag is pushed:

   ```
   git switch main && git pull
   git tag vX.Y.Z && git push origin vX.Y.Z
   ```

4. The merge runs the web checks and browser flow tests on `main` without building
   an APK.
5. The tag runs the full `ci` workflow: formatting, types, unit tests, browser
   flow tests, the signed APK, and then the `release` job. The release job
   checks that the tag equals the version in `package.json` and publishes
   **Household X.Y.Z** with `cashflow-X.Y.Z.apk` attached and notes generated
   from the commits since the previous release.
6. Install `cashflow-X.Y.Z.apk` as described in [install.md](install.md).


## When it goes wrong

- **The tag does not match `package.json`** (the release job fails): delete the
  tag (`git push origin :refs/tags/vX.Y.Z` and `git tag -d vX.Y.Z`), fix the
  version and tag again.
- **No release key configured:** the APK is a debug build and cannot update an
  installed release; the release is still created, so do not use it. Set the
  secrets first (install.md, step 2).
- **A release has a bug:** do not edit or re-tag it. Fix it and release the next
  patch version.
