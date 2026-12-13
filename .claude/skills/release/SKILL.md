---
name: release
description: Publish a new version of teslo-shop. Reviews what changed since the last release, completes the [Unreleased] section of CHANGELOG.md, proposes the semantic version, and runs scripts/release.sh, which bumps the version, merges develop into main and pushes (GitHub Actions then tags and publishes the release, and Vercel deploys main to production). Use when the user asks to release, publish a version, deploy to production, cut a release or tag a version.
---

# Release

Releases go from `develop` (the working branch) to `main` (only released versions). Pushing to
`main` runs `.github/workflows/release.yml`, which runs CI and publishes the GitHub release
`vX.Y.Z` with the notes of that version from `CHANGELOG.md`. Vercel deploys `main` to
production, and its build applies the pending Prisma migrations to the production database.

## Steps

1. **Check the state.** Be on `develop`, with a clean working tree, in sync with `origin/develop`
   (`git status`, `git fetch`, `git log origin/develop..develop`). If not, tell the user what is
   pending and stop.

2. **See what changed since the last release.** `git log --oneline origin/main..develop`
   (and `git describe --tags --abbrev=0` for the last tag, if any).

3. **Complete the changelog.** Compare those commits with the `## [Unreleased]` section of
   `CHANGELOG.md` and add what is missing, in English, in the Keep a Changelog groups
   (`Added`, `Changed`, `Fixed`, `Removed`, `Security`). Describe changes for users, not commit
   by commit. Commit it on `develop` and push it (`git push origin develop`).

4. **Check the migrations.** `git diff --stat origin/main..develop -- prisma/migrations`. If
   there are new ones, tell the user which, what they do to existing data, and remind them to
   back up the production database before publishing: they run on the Vercel build.

5. **Propose the version** (semantic versioning, current version in `package.json`):
   - `major`: incompatible changes (removed pages or features, data migrations that can't be
     undone and change behavior users rely on);
   - `minor`: new features;
   - `patch`: only fixes.
   Tell the user the proposed version and why.

6. **Dry run.** `scripts/release.sh <major|minor|patch|X.Y.Z> --dry-run` and show the user the
   version and the notes that will be published.

7. **Ask for confirmation before publishing.** The release pushes to `main`, deploys to
   production and publishes a GitHub release: it is outward facing and hard to undo. Do not run
   it without an explicit yes.

8. **Publish.** `scripts/release.sh <version>`. It needs Postgres running (`docker compose up -d`)
   and a `.env` for the tests. It updates `package.json` and `CHANGELOG.md`, runs typecheck, lint
   and tests, commits `release vX.Y.Z [skip ci]` on `develop` (the release workflow already tests
   that code), merges into `main` and pushes both branches.

9. **Follow the workflow** with `gh run watch` on the latest `release.yml` run, and report the
   result: the release URL (`gh release view vX.Y.Z --json url -q .url`) or the failing step.
   Remind the user to check the Vercel deployment.

## If something fails

- Typecheck, lint or tests fail in `release.sh`: the files are restored and nothing is committed
  or pushed. Fix the problem on `develop` and start again.
- The workflow fails after the push: the tag is not created until the last step, so the
  release can be retried by fixing the problem and pushing to `main` again with the same version
  (the workflow only publishes versions that have no tag yet).
- Never move or delete a published tag without asking the user.
