CREATE TABLE IF NOT EXISTS history_monthly (company_id TEXT NOT NULL, month TEXT NOT NULL, total INTEGER NOT NULL, price_sum REAL NOT NULL, days_sum REAL NOT NULL, PRIMARY KEY(company_id,month));
-- @statement
CREATE TABLE IF NOT EXISTS history_carriers (company_id TEXT NOT NULL, carrier_id TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY(company_id,carrier_id));
-- @statement
CREATE TABLE IF NOT EXISTS history_regions (company_id TEXT NOT NULL, region TEXT NOT NULL, total INTEGER NOT NULL, price_sum REAL NOT NULL, days_sum REAL NOT NULL, PRIMARY KEY(company_id,region));
-- @statement
INSERT OR REPLACE INTO history_monthly SELECT company_id,substr(created_at,1,7),COUNT(*),SUM(price),SUM(days) FROM historical_quotes GROUP BY company_id,substr(created_at,1,7);
-- @statement
INSERT OR REPLACE INTO history_carriers SELECT company_id,carrier_id,COUNT(*) FROM historical_quotes GROUP BY company_id,carrier_id;
-- @statement
INSERT OR REPLACE INTO history_regions SELECT company_id,region,COUNT(*),SUM(price),SUM(days) FROM historical_quotes GROUP BY company_id,region;
