CREATE TABLE IF NOT EXISTS game_orders (
  id TEXT PRIMARY KEY,
  player_hash TEXT NOT NULL,
  amount TEXT NOT NULL,
  payment_id TEXT UNIQUE,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS game_orders_player ON game_orders(player_hash, created);
