# worker/ — secure webhook and publishing logic (design notes)

This folder holds design notes for the server-side part of LawVault.
Nothing here is deployed. The actual worker code skeleton lives in
`../bot/worker.js`; these notes explain how publishing should work when
the owner is ready to deploy.

## Intended architecture

1. GitHub Pages serves the static website (this repository).
2. A Cloudflare Worker receives the Telegram webhook.
3. The Worker checks the sender's Telegram user id against `ADMIN_IDS`.
4. The Worker validates every requested change against an allowlist
   (sections, theme colours, modes, `https://` links, plain-text fields).
5. The Worker fetches the current `data/site-config.json` and
   `data/content.json` from GitHub (read via the GitHub contents API).
6. It applies the change, serialises the JSON, and commits it back
   through the GitHub contents API using `GITHUB_TOKEN`.
7. GitHub Pages rebuilds automatically; the Worker confirms success to
   the administrator only after GitHub accepts the commit.

## Concurrency

Use the GitHub contents API `sha` of the file being updated so that two
simultaneous edits do not silently overwrite each other: if the `sha`
has changed since the Worker read the file, abort and ask the
administrator to retry.

## What is never stored here

- No `BOT_TOKEN`, no `GITHUB_TOKEN`, no passwords, no API keys.
- Those live in Cloudflare secrets only.

## Festival themes

Festival date ranges live in `data/site-config.json` under
`theme.festivals`. The website applies them automatically on the matching
day; the bot does not need to do anything for festivals to work. The
administrator only needs to confirm the festival dates each year
(Diwali, Holi, Onam, Eid al-Fitr move every year).
