CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, quota INTEGER NOT NULL, rpm INTEGER NOT NULL, price REAL NOT NULL);
-- @statement
CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, role TEXT NOT NULL, password_hash TEXT NOT NULL, salt TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active');
-- @statement
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
-- @statement
CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, company_id TEXT NOT NULL UNIQUE REFERENCES companies(id), plan_id TEXT NOT NULL REFERENCES plans(id), status TEXT NOT NULL DEFAULT 'active', period TEXT NOT NULL, quota_extra INTEGER NOT NULL DEFAULT 0, financial_limit REAL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS subscription_history (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, plan_id TEXT NOT NULL, action TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS apps (id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL, description TEXT DEFAULT '', environment TEXT NOT NULL, owner TEXT NOT NULL, services TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, app_id TEXT NOT NULL REFERENCES apps(id), name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL, services TEXT NOT NULL, expires INTEGER, last_used TEXT, status TEXT NOT NULL DEFAULT 'active', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS carriers (id TEXT PRIMARY KEY, name TEXT NOT NULL, service TEXT NOT NULL, region TEXT NOT NULL, min_zip INTEGER NOT NULL, max_zip INTEGER NOT NULL, max_weight REAL NOT NULL, max_dimension REAL NOT NULL, base REAL NOT NULL, per_kg REAL NOT NULL, extra REAL NOT NULL, insurance REAL NOT NULL, discount REAL NOT NULL, days INTEGER NOT NULL, prep INTEGER NOT NULL, cutoff INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, restricted TEXT NOT NULL DEFAULT '[]', updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS tariff_history (id TEXT PRIMARY KEY, carrier_id TEXT NOT NULL, snapshot TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS holidays (date TEXT PRIMARY KEY, name TEXT NOT NULL);
-- @statement
CREATE TABLE IF NOT EXISTS quotes (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, app_id TEXT NOT NULL, input TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS usage_events (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, app_id TEXT NOT NULL, key_id TEXT NOT NULL, period TEXT NOT NULL, endpoint TEXT NOT NULL, units INTEGER NOT NULL CHECK(units>0), idem TEXT, fingerprint TEXT NOT NULL, response TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(company_id,app_id,idem));
-- @statement
CREATE INDEX IF NOT EXISTS usage_company_period ON usage_events(company_id,period,created);
-- @statement
CREATE TRIGGER IF NOT EXISTS guard_usage BEFORE INSERT ON usage_events BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM subscriptions s JOIN companies c ON c.id=s.company_id JOIN api_keys k ON k.id=NEW.key_id JOIN apps a ON a.id=k.app_id WHERE s.company_id=NEW.company_id AND s.period=NEW.period AND s.status='active' AND c.status='active' AND k.company_id=c.id AND k.status='active' AND (k.expires IS NULL OR k.expires>NEW.created) AND a.id=NEW.app_id AND a.status='active') THEN RAISE(ABORT,'access_blocked') END;
 SELECT CASE WHEN (SELECT COALESCE(SUM(units),0) FROM usage_events WHERE company_id=NEW.company_id AND period=NEW.period)+NEW.units > (SELECT p.quota+s.quota_extra FROM subscriptions s JOIN plans p ON p.id=s.plan_id WHERE s.company_id=NEW.company_id) THEN RAISE(ABORT,'quota_exceeded') END;
 SELECT CASE WHEN (SELECT COALESCE(SUM(units),0) FROM usage_events WHERE company_id=NEW.company_id AND created>NEW.created-60)+NEW.units > (SELECT p.rpm FROM subscriptions s JOIN plans p ON p.id=s.plan_id WHERE s.company_id=NEW.company_id) THEN RAISE(ABORT,'rate_exceeded') END;
END;
-- @statement
CREATE TABLE IF NOT EXISTS request_logs (id TEXT PRIMARY KEY, company_id TEXT, app_id TEXT, key_prefix TEXT, endpoint TEXT NOT NULL, method TEXT NOT NULL, status INTEGER NOT NULL, ms REAL NOT NULL, units INTEGER NOT NULL DEFAULT 0, service TEXT, created INTEGER NOT NULL);
-- @statement
CREATE INDEX IF NOT EXISTS logs_company_created ON request_logs(company_id,created);
-- @statement
CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, period TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL, credit REAL NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS incidents (id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, company_id TEXT, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS contacts (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- @statement
CREATE TABLE IF NOT EXISTS auth_attempts (identity TEXT PRIMARY KEY, count INTEGER NOT NULL, reset INTEGER NOT NULL);
-- @statement
ALTER TABLE companies ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
-- @statement
CREATE TABLE IF NOT EXISTS coverage (id TEXT PRIMARY KEY, carrier_id TEXT NOT NULL REFERENCES carriers(id), min_zip INTEGER NOT NULL, max_zip INTEGER NOT NULL, region TEXT NOT NULL);
-- @statement
CREATE TABLE IF NOT EXISTS tariff_rules (id TEXT PRIMARY KEY, carrier_id TEXT NOT NULL REFERENCES carriers(id), max_weight REAL NOT NULL, multiplier REAL NOT NULL);
-- @statement
CREATE TABLE IF NOT EXISTS historical_quotes (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, carrier_id TEXT NOT NULL, price REAL NOT NULL, days INTEGER NOT NULL, region TEXT NOT NULL, created_at TEXT NOT NULL);
-- @statement
CREATE TABLE IF NOT EXISTS historical_requests (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, status INTEGER NOT NULL, ms INTEGER NOT NULL, created_at TEXT NOT NULL);
-- @statement
CREATE INDEX IF NOT EXISTS history_quotes_company ON historical_quotes(company_id,created_at);
-- @statement
CREATE INDEX IF NOT EXISTS history_requests_company ON historical_requests(company_id,created_at);
