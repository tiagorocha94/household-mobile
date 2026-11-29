# Workflow

How to work on the project. The rules for agents are in [AGENTS.md](../AGENTS.md),
the design in [design.md](design.md).

## Before changing anything

1. Pull the latest `main` and branch from it: changes may be merged elsewhere at
   almost the same time.
2. Read [AGENTS.md](../AGENTS.md) and the design page of the feature you are changing.
3. Check that the project is healthy: `npm run format:check`, `npm run check`,
   `npm test` and `npm run e2e`.

## Commits

- Conventional format `type: description` (feat, fix, chore, docs, refactor,
  test, style, perf, ci, build).
- Each commit is atomic.

## Pull requests

`main` only changes through a pull request, which must pass the CI checks and is
squash merged, so the title of the pull request becomes the commit on `main` and
follows the conventional format above. Branches are named `type/short-topic`
(for example `feat/limit-warning`) and are deleted after the merge. Keep a pull
request to one unit of work with its tests and docs. Release tags (`vX.Y.Z`) are
created by the maintainer on `main` after the release steps in
[releasing.md](releasing.md).

Pull requests never build the signed APK: that only happens when the `ci` workflow
is started by hand or a version tag is pushed, so the signing key is not available to
code in a pull request.
