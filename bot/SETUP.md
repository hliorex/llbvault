# LawVault bot — setup notes (skeleton only)

This bot is **not deployed and not running**. `bot/worker.js` is a skeleton
showing the intended shape. Do not put real credentials in this folder,
in the website files, in `data/*.json`, or anywhere in the public repository.

## What the bot will do when deployed

- Act as a website-management control panel only.
- Manage Today's Notes (`/today`), Latest Updates (`/updates`), semesters
  and subjects (`/semesters`), case laws (`/caselaws`), previous papers
  (`/papers`), exam preparation (`/exam`), pending content (`/pending`),
  announcements (`/announce`), homepage layout (`/layout`), themes
  (`/theme`), contact cards (`/contact`), and publish status (`/preview`,
  `/dashboard`) — by editing `data/site-config.json` and `data/content.json`.
- Never download, upload, mirror, or manage Google Drive files.
- Never accept a management command from a Telegram user id that is not on
  the admin allowlist. A username alone is not authorisation.

## What the owner still needs before deployment

1. **Telegram bot token** — create a bot with BotFather and keep the token
   as a Cloudflare secret. Never paste it in chat, in a file in this
   repository, or in `data/*.json`.
2. **The owner's Telegram user id** — for the `ADMIN_IDS` allowlist. Add
   trusted editors only as separate ids, if needed.
3. **A Cloudflare account** — to host the Workers webhook.
4. **A GitHub token** — narrowly scoped, with write access to only this one
   repository's contents, stored as a Cloudflare secret. It must never
   appear in the public repository.
5. **Real content** — real case laws, previous papers, exam resources, and
   contact destinations, entered through the bot or by editing
   `data/content.json`. The site currently contains demo/placeholder entries
   for those sections on purpose.

## Deployment outline (when the owner is ready)

1. Create the Telegram bot and note its token (secret only).
2. Create a Cloudflare Worker from `bot/worker.js`.
3. Set these Cloudflare secrets/environment variables:
   `BOT_TOKEN`, `ADMIN_IDS`, `GITHUB_TOKEN`, `GITHUB_REPO`,
   `GITHUB_BRANCH`.
4. Set the Telegram webhook to the Worker URL.
5. Test with `/start` and `/help` from the admin account only.
6. Implement one management command at a time, following the pattern
   already in `worker.js`: validate the admin, validate every field
   against an allowlist, fetch the current `data/*.json` from GitHub,
   apply the change, commit it back through the GitHub API, and confirm
   success only after GitHub accepts the commit.
7. Keep a way to restore a previous known-good configuration
   (GitHub history already gives you this: revert that commit).

## Security rules that must stay in place

- Bot tokens and GitHub tokens live in Cloudflare secrets only.
- No token, password, or API key goes in HTML, CSS, JavaScript,
  `data/*.json`, or any public repository file.
- Configuration text from Telegram is treated as plain text, never as
  HTML or script, both in the worker and on the website.
- Only `https://` links are accepted for Drive or contact links.
- Only the allowlisted theme colours and modes in `worker.js` are accepted.
