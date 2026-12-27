CREATE TABLE IF NOT EXISTS operator_quotes (
 id TEXT PRIMARY KEY,
 company_id TEXT NOT NULL REFERENCES companies(id),
 created_by TEXT NOT NULL REFERENCES users(id),
 input TEXT NOT NULL,
 result TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'aberta',
 selected_carrier TEXT,
 expires_at INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- @statement
CREATE INDEX IF NOT EXISTS operator_quotes_company_created ON operator_quotes(company_id,created_at DESC);
