ALTER TABLE replay_sessions
    ADD COLUMN IF NOT EXISTS watchlist VARCHAR(255) NOT NULL DEFAULT 'AAPL',
    ADD COLUMN IF NOT EXISTS active_asset VARCHAR(16) NOT NULL DEFAULT 'AAPL',
    ADD COLUMN IF NOT EXISTS replay_speed_ms INTEGER NOT NULL DEFAULT 1300,
    ADD COLUMN IF NOT EXISTS fee_bps DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS slippage_bps DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS latency_ticks INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS max_position_notional DOUBLE PRECISION NOT NULL DEFAULT 5000,
    ADD COLUMN IF NOT EXISTS max_drawdown_pct DOUBLE PRECISION NOT NULL DEFAULT 20,
    ADD COLUMN IF NOT EXISTS max_trades INTEGER NOT NULL DEFAULT 25,
    ADD COLUMN IF NOT EXISTS auto_halt_on_risk BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS halted_reason TEXT,
    ADD COLUMN IF NOT EXISTS xp_points INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS level INTEGER NOT NULL DEFAULT 1;

ALTER TABLE replay_trades
    ADD COLUMN IF NOT EXISTS asset VARCHAR(16) NOT NULL DEFAULT 'AAPL',
    ADD COLUMN IF NOT EXISTS order_type VARCHAR(16) NOT NULL DEFAULT 'market',
    ADD COLUMN IF NOT EXISTS fee_paid DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS slippage_paid DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS linked_order_id BIGINT;

CREATE TABLE IF NOT EXISTS replay_orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id BIGINT NOT NULL REFERENCES replay_sessions(id) ON DELETE CASCADE,
    side VARCHAR(8) NOT NULL,
    asset VARCHAR(16) NOT NULL,
    order_type VARCHAR(16) NOT NULL DEFAULT 'market',
    limit_price DOUBLE PRECISION,
    notional DOUBLE PRECISION NOT NULL,
    close_fraction DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    created_candle_index INTEGER NOT NULL,
    filled_candle_index INTEGER,
    filled_price DOUBLE PRECISION,
    latency_remaining_ticks INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_replay_orders_session_id ON replay_orders (session_id);
CREATE INDEX IF NOT EXISTS ix_replay_orders_status ON replay_orders (status);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_replay_trades_linked_order'
    ) THEN
        ALTER TABLE replay_trades
            ADD CONSTRAINT fk_replay_trades_linked_order
            FOREIGN KEY (linked_order_id) REFERENCES replay_orders(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS replay_achievements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slug VARCHAR(64) NOT NULL,
    title VARCHAR(120) NOT NULL,
    description VARCHAR(255) NOT NULL,
    earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, slug)
);

CREATE INDEX IF NOT EXISTS ix_replay_achievements_user_id ON replay_achievements (user_id);
