import pg from "pg";

const { Pool } = pg;
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30_000
});

export async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      telegram_id BIGINT PRIMARY KEY,
      username TEXT,
      first_name TEXT NOT NULL DEFAULT '',
      balance_cents BIGINT NOT NULL DEFAULT 100000 CHECK (balance_cents >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS game_history (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
      game TEXT NOT NULL CHECK (game IN ('crash', 'dice', 'roulette', 'plinko')),
      stake_cents BIGINT NOT NULL CHECK (stake_cents > 0),
      payout_cents BIGINT NOT NULL DEFAULT 0 CHECK (payout_cents >= 0),
      multiplier NUMERIC(12, 4),
      outcome TEXT NOT NULL CHECK (outcome IN ('win', 'loss')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE game_history DROP CONSTRAINT IF EXISTS game_history_game_check;
    ALTER TABLE game_history ADD CONSTRAINT game_history_game_check CHECK (game IN ('crash', 'dice', 'roulette', 'plinko'));
    CREATE INDEX IF NOT EXISTS game_history_user_date_idx
      ON game_history(telegram_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS users_balance_idx ON users(balance_cents DESC);
    CREATE TABLE IF NOT EXISTS active_crash_games (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      stake_cents BIGINT NOT NULL CHECK (stake_cents > 0),
      crash_at NUMERIC(12, 2) NOT NULL CHECK (crash_at >= 1),
      starts_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
