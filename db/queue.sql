CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, app_id TEXT NOT NULL, key_id TEXT NOT NULL, idem TEXT, fingerprint TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL, result TEXT, attempts INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, UNIQUE(company_id,app_id,idem));
-- @statement
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status,updated);
