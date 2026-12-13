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
      altr_exp INTEGER NOT NULL DEFAULT 0 CHECK (altr_exp >= 0),
      cash_balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (cash_balance_cents >= 0),
      slots_free_spins INTEGER NOT NULL DEFAULT 0 CHECK (slots_free_spins >= 0),
      slots_free_spin_bet_cents BIGINT NOT NULL DEFAULT 1000 CHECK (slots_free_spin_bet_cents >= 0),
      slots_pending_payout_cents BIGINT NOT NULL DEFAULT 0 CHECK (slots_pending_payout_cents >= 0),
      fruit_slots_free_spins INTEGER NOT NULL DEFAULT 0 CHECK (fruit_slots_free_spins >= 0),
      fruit_slots_free_spin_bet_cents BIGINT NOT NULL DEFAULT 1000 CHECK (fruit_slots_free_spin_bet_cents >= 0),
      fruit_slots_pending_payout_cents BIGINT NOT NULL DEFAULT 0 CHECK (fruit_slots_pending_payout_cents >= 0),
      sakura_slots_free_spins INTEGER NOT NULL DEFAULT 0 CHECK (sakura_slots_free_spins >= 0),
      sakura_slots_free_spin_bet_cents BIGINT NOT NULL DEFAULT 1000 CHECK (sakura_slots_free_spin_bet_cents >= 0),
      sakura_x_free_spins INTEGER NOT NULL DEFAULT 0 CHECK (sakura_x_free_spins >= 0),
      sakura_x_free_spin_bet_cents BIGINT NOT NULL DEFAULT 1000 CHECK (sakura_x_free_spin_bet_cents >= 0),
      sakura_x_bonus_total_spins INTEGER NOT NULL DEFAULT 0 CHECK (sakura_x_bonus_total_spins >= 0),
      sakura_x_bonus_x JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS game_history (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
      game TEXT NOT NULL CHECK (game IN ('crash', 'dice', 'roulette', 'plinko', 'slots', 'fruit_slots', 'sakura_slots', 'sakura_x_slots', 'altr', 'coin_flip', 'mines', 'towers', 'doors', 'frontier', 'atlantis', 'nova', 'upgrade', 'perfect_stack', 'limbo', 'hilo', 'gold_fish')),
      stake_cents BIGINT NOT NULL CHECK (stake_cents >= 0),
      payout_cents BIGINT NOT NULL DEFAULT 0 CHECK (payout_cents >= 0),
      multiplier NUMERIC(12, 4),
      outcome TEXT NOT NULL CHECK (outcome IN ('win', 'loss')),
      pocket INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE game_history DROP CONSTRAINT IF EXISTS game_history_game_check;
    ALTER TABLE game_history ADD CONSTRAINT game_history_game_check CHECK (game IN ('crash', 'dice', 'roulette', 'plinko', 'slots', 'fruit_slots', 'sakura_slots', 'sakura_x_slots', 'altr', 'coin_flip', 'mines', 'towers', 'doors', 'frontier', 'atlantis', 'nova', 'upgrade', 'perfect_stack', 'limbo', 'hilo', 'gold_fish'));
    ALTER TABLE users ADD COLUMN IF NOT EXISTS altr_exp INTEGER NOT NULL DEFAULT 0 CHECK (altr_exp >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS cash_balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (cash_balance_cents >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS slots_free_spins INTEGER NOT NULL DEFAULT 0 CHECK (slots_free_spins >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS slots_free_spin_bet_cents BIGINT NOT NULL DEFAULT 1000 CHECK (slots_free_spin_bet_cents >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS slots_pending_payout_cents BIGINT NOT NULL DEFAULT 0 CHECK (slots_pending_payout_cents >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS fruit_slots_free_spins INTEGER NOT NULL DEFAULT 0 CHECK (fruit_slots_free_spins >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS fruit_slots_free_spin_bet_cents BIGINT NOT NULL DEFAULT 1000 CHECK (fruit_slots_free_spin_bet_cents >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS fruit_slots_pending_payout_cents BIGINT NOT NULL DEFAULT 0 CHECK (fruit_slots_pending_payout_cents >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS sakura_slots_free_spins INTEGER NOT NULL DEFAULT 0 CHECK (sakura_slots_free_spins >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS sakura_slots_free_spin_bet_cents BIGINT NOT NULL DEFAULT 1000 CHECK (sakura_slots_free_spin_bet_cents >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS sakura_x_free_spins INTEGER NOT NULL DEFAULT 0 CHECK (sakura_x_free_spins >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS sakura_x_free_spin_bet_cents BIGINT NOT NULL DEFAULT 1000 CHECK (sakura_x_free_spin_bet_cents >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS sakura_x_bonus_total_spins INTEGER NOT NULL DEFAULT 0 CHECK (sakura_x_bonus_total_spins >= 0);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS classic_remainder INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS sakura_x_bonus_x JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE game_history ADD COLUMN IF NOT EXISTS pocket INTEGER;
    ALTER TABLE game_history DROP CONSTRAINT IF EXISTS game_history_stake_cents_check;
    ALTER TABLE game_history ADD CONSTRAINT game_history_stake_cents_check CHECK (stake_cents >= 0);
    CREATE TABLE IF NOT EXISTS admin_access (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      granted_by BIGINT NOT NULL,
      granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS admin_access_granted_at_idx ON admin_access(granted_at DESC);
    CREATE TABLE IF NOT EXISTS balance_ledger (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
      admin_telegram_id BIGINT NOT NULL,
      wallet TEXT NOT NULL CHECK (wallet IN ('virtual', 'cash')),
      amount_cents BIGINT NOT NULL CHECK (amount_cents <> 0),
      balance_after_cents BIGINT NOT NULL CHECK (balance_after_cents >= 0),
      reason TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE balance_ledger ADD COLUMN IF NOT EXISTS operation_id UUID;
    CREATE UNIQUE INDEX IF NOT EXISTS ledger_once ON balance_ledger(admin_telegram_id,operation_id);
    CREATE INDEX IF NOT EXISTS balance_ledger_user_date_idx ON balance_ledger(telegram_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS game_history_user_date_idx
      ON game_history(telegram_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS users_balance_idx ON users(balance_cents DESC);
    CREATE TABLE IF NOT EXISTS mines_rounds (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      board JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS active_crash_games (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      stake_cents BIGINT NOT NULL CHECK (stake_cents > 0),
      stake2_cents BIGINT CHECK (stake2_cents > 0),
      cashed_out1 BOOLEAN NOT NULL DEFAULT FALSE,
      cashed_out2 BOOLEAN NOT NULL DEFAULT FALSE,
      payout1_cents BIGINT NOT NULL DEFAULT 0,
      payout2_cents BIGINT NOT NULL DEFAULT 0,
      cashout1_multiplier NUMERIC(12, 2),
      cashout2_multiplier NUMERIC(12, 2),
      crash_at NUMERIC(12, 2) NOT NULL CHECK (crash_at >= 1),
      starts_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS round_key UUID DEFAULT gen_random_uuid();
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS target1 NUMERIC(12,2);
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS target2 NUMERIC(12,2);
    ALTER TABLE game_history ADD COLUMN IF NOT EXISTS round_key UUID;
    ALTER TABLE game_history ADD COLUMN IF NOT EXISTS crash_slot SMALLINT;
    CREATE UNIQUE INDEX IF NOT EXISTS crash_once ON game_history(round_key,crash_slot);
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS stake2_cents BIGINT;
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS cashed_out1 BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS cashed_out2 BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS payout1_cents BIGINT NOT NULL DEFAULT 0;
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS payout2_cents BIGINT NOT NULL DEFAULT 0;
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS cashout1_multiplier NUMERIC(12, 2);
    ALTER TABLE active_crash_games ADD COLUMN IF NOT EXISTS cashout2_multiplier NUMERIC(12, 2);
    CREATE TABLE IF NOT EXISTS frontier_slots (
      telegram_id BIGINT REFERENCES users(telegram_id) ON DELETE CASCADE,
      theme TEXT NOT NULL,
      state JSONB NOT NULL,
      PRIMARY KEY(telegram_id,theme)
    );
    CREATE TABLE IF NOT EXISTS doors_rounds (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      round JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hilo_rounds (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      state JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gold_fish_rounds (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      state JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS limbo_rounds (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      version INTEGER NOT NULL, receipt JSONB NOT NULL, due_at TIMESTAMPTZ,
      recent JSONB NOT NULL DEFAULT '[]'::jsonb
    );
    CREATE INDEX IF NOT EXISTS limbo_due ON limbo_rounds(due_at) WHERE due_at IS NOT NULL;
    CREATE TABLE IF NOT EXISTS perfect_stack_rounds (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      state JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS upgrade_rounds (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      version INTEGER NOT NULL, receipt JSONB NOT NULL, due_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS upgrade_due ON upgrade_rounds(due_at) WHERE due_at IS NOT NULL;
    CREATE TABLE IF NOT EXISTS towers_rounds (
      telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
      id UUID NOT NULL,mode TEXT NOT NULL CHECK(mode IN ('easy','normal','hard')),
      rows JSONB NOT NULL,floor INTEGER NOT NULL DEFAULT 0 CHECK(floor BETWEEN 0 AND 9),
      phase TEXT NOT NULL CHECK(phase IN ('playing','won','lost','finished')),
      earned_cents BIGINT NOT NULL DEFAULT 0,updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE towers_rounds ADD COLUMN IF NOT EXISTS stake_cents BIGINT;
    ALTER TABLE towers_rounds ADD COLUMN IF NOT EXISTS target_floor SMALLINT CHECK (target_floor BETWEEN 1 AND 9);
    CREATE TABLE IF NOT EXISTS towers_rewards (
      telegram_id BIGINT NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
      reward_day DATE NOT NULL, earned_cents BIGINT NOT NULL DEFAULT 0,
      PRIMARY KEY(telegram_id,reward_day)
    );
  `);
}
