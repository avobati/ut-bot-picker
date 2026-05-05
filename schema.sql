CREATE TABLE IF NOT EXISTS scans (
  id            SERIAL PRIMARY KEY,
  week_code     TEXT NOT NULL,
  ran_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  candidates    INT NOT NULL DEFAULT 0,
  top_picks     INT NOT NULL DEFAULT 5,
  UNIQUE(week_code)
);

CREATE TABLE IF NOT EXISTS signals (
  id              SERIAL PRIMARY KEY,
  scan_id         INT REFERENCES scans(id) ON DELETE CASCADE,
  ticker          TEXT NOT NULL,
  company         TEXT,
  signal_type     TEXT NOT NULL DEFAULT 'BUY',
  price_at_signal NUMERIC(10,2),
  atr_value       NUMERIC(10,4),
  trailing_stop   NUMERIC(10,2),
  score           NUMERIC(5,1),
  score_breakdown JSONB,
  rank            INT,
  market_cap      BIGINT,
  exchange        TEXT,
  sector          TEXT,
  rsi             NUMERIC(5,2),
  rel_volume      NUMERIC(5,2),
  float_short     NUMERIC(5,2),
  avg_volume      BIGINT,
  price           NUMERIC(10,2),
  price_1w        NUMERIC(10,2),
  price_2w        NUMERIC(10,2),
  price_4w        NUMERIC(10,2),
  price_12w       NUMERIC(10,2),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_signals_scan_rank ON signals(scan_id, rank);
CREATE INDEX IF NOT EXISTS idx_signals_ticker ON signals(ticker);
CREATE INDEX IF NOT EXISTS idx_scans_week ON scans(week_code);
