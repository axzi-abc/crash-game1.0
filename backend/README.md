# ARCADE Telegram backend

Node.js 20+ API and Telegram bot for the ARCADE Mini App.

## Environment variables

Copy `.env.example` to `.env` for local development and fill in the values. Never commit `.env` or expose `BOT_TOKEN`.

- `BOT_TOKEN`: token from @BotFather.
- `MINI_APP_URL`: HTTPS URL of the Mini App.
- `DATABASE_URL`: PostgreSQL connection string.
- `ADMIN_TELEGRAM_ID`: numeric Telegram user ID authorized for admin endpoints.
- `ALLOWED_ORIGINS`: comma-separated allowed web origins.

## Run locally

```sh
npm install
npm start
```

The service creates its PostgreSQL tables on startup and exposes `/health`, Telegram-authenticated `/api/me` and `/api/history`, public `/api/leaderboard`, and an admin-only `/api/admin/overview`.

## Important implementation boundary

This is the initial infrastructure layer. It does not yet execute game rounds or change balances. Before enabling multiplayer play, all wagers, random outcomes, payouts, and balance updates must be implemented transactionally on the server; never trust a result calculated by the browser.
