CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
-- @statement
ALTER TABLE companies ADD COLUMN workspace_id TEXT;
-- @statement
ALTER TABLE carriers ADD COLUMN workspace_id TEXT;
-- @statement
ALTER TABLE incidents ADD COLUMN workspace_id TEXT;
-- @statement
CREATE TABLE IF NOT EXISTS workspace_holidays (workspace_id TEXT NOT NULL, date TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(workspace_id,date));
-- @statement
CREATE INDEX IF NOT EXISTS companies_workspace ON companies(workspace_id);
-- @statement
CREATE INDEX IF NOT EXISTS carriers_workspace ON carriers(workspace_id);
-- @statement
CREATE INDEX IF NOT EXISTS incidents_workspace ON incidents(workspace_id);
