# LawVault V10 — Rollback

V10 is the main release on `hliorex/llbvault` (GitHub Pages,
`main`/root, https://hliorex.github.io/llbvault/). If anything goes
wrong, the previous releases can be restored exactly. Nothing in a
rollback deletes anything: V10 stays recoverable too.

## Backup branches (create/verify before publishing V10)

- **`v9-backup`** — create from the live `main` head (the V9 public
  release, including the beta-label polish) immediately before the
  V10 upload overwrites `main`. This is the primary rollback target.
- **`v7-backup`** — the V7 "Everest" release (already exists).
- **`v5-backup`** — the V5 stable release (already exists).
- Older `v3-backup`, `v4-backup`, `v6-backup` also exist.

Local sources are also kept: `~/workspace/llb-notes-site-v9/` (V9),
`~/workspace/llb-notes-site-v9.1-beta/` (V9.1 beta, separate site),
`~/workspace/llb-notes-site-v10/` (this release).

## Rollback method A — from the GitHub branch (recommended)

1. On GitHub, open the `hliorex/llbvault` repository.
2. Use the branch switcher (top-left, above the file list) and select
   `v9-backup` (or `v7-backup` / `v5-backup` for an older restore).
3. Open a pull request from that branch into `main`, review that the
   diff is "V10 → V9", then merge. Alternatively restore file-by-file
   from the branch in the web editor.
4. V10 added exactly one new file versus V9: `assets/js/v10.js`.
   Delete it from `main` as part of the rollback so no orphan file
   remains. No V9 files were deleted by V10.
5. Wait for the GitHub Pages rebuild (usually under a minute), then
   open https://hliorex.github.io/llbvault/ and confirm the V9 site
   loads, the 3D library renders, and `admin.html` still works.

## Rollback method B — from the local V9 folder

Re-upload every file from `~/workspace/llb-notes-site-v9/` to the
repository root on `main`, replacing the V10 files, and delete
`assets/js/v10.js`. Then verify as in method A.

## What rollback does not touch

- **Google Sheet / Apps Script:** the database and admin API are
  additive and version-independent; rolling the site back changes no
  Sheet data and leaves the Apps Script deployment running.
- **Beta site:** `hliorex/llbvault-beta` (V9.1 beta) is a separate
  repository and is unaffected by a main-site rollback.
- **Visitor state:** bookmarks, recent views, theme choices,
  animation settings and checklist state use the same browser-storage
  keys across V9/V10 on purpose.

## After a rollback

- The service-worker cache name returns to the V9 cache
  (`lawvault-v9-release-1` line); the V10 cache
  (`lawvault-v10-release-1`) is purged on the next visit. Returning
  visitors may see the previous build on the first refresh and the
  rolled-back build on the next (stale-while-revalidate). If the site
  still looks like V10, hard-reload or clear site data for
  `hliorex.github.io`.
- Keep `v9-backup` until V10 has been confirmed working on the
  owner's phone; do not delete backup branches as part of a rollback.
