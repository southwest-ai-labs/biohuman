-- BioHuman Optional Auth & MCP Multi-Agent Store (Dedicated D1: biohuman-mcp)
-- Strictly isolated from local-first PWA and from migrations/strava-0001.sql.
-- Stores ONLY auth metadata, hashed tokens, grants, revocable connections, audit log & opt-in scoped snapshots.
-- NEVER stores plaintext tokens, Strava credentials, vault passphrases, or medical records.

CREATE TABLE IF NOT EXISTS mcp_users (
  user_id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  master_enabled INTEGER NOT NULL DEFAULT 1 CHECK (master_enabled IN (0, 1)),
  privacy_mode TEXT NOT NULL DEFAULT 'strict-e2ee' CHECK (privacy_mode IN ('strict-e2ee', 'scoped-mcp-cloud')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mcp_passkeys (
  credential_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  public_key_cose TEXT NOT NULL,
  sign_count INTEGER NOT NULL DEFAULT 0,
  device_label TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES mcp_users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mcp_passkeys_user ON mcp_passkeys(user_id);

CREATE TABLE IF NOT EXISTS mcp_oauth_codes (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  scopes_json TEXT NOT NULL,
  allow_direct_write INTEGER NOT NULL DEFAULT 0 CHECK (allow_direct_write IN (0, 1)),
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL CHECK (code_challenge_method = 'S256'),
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES mcp_users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mcp_oauth_codes_exp ON mcp_oauth_codes(expires_at);

CREATE TABLE IF NOT EXISTS mcp_grants (
  grant_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  scopes_json TEXT NOT NULL,
  allow_direct_write INTEGER NOT NULL DEFAULT 0 CHECK (allow_direct_write IN (0, 1)),
  privacy_mode TEXT NOT NULL CHECK (privacy_mode IN ('strict-e2ee', 'scoped-mcp-cloud')),
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (user_id) REFERENCES mcp_users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mcp_grants_user ON mcp_grants(user_id);

CREATE TABLE IF NOT EXISTS mcp_connections (
  connection_id TEXT PRIMARY KEY,
  grant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  device_label TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  scopes_json TEXT NOT NULL,
  allow_direct_write INTEGER NOT NULL DEFAULT 0 CHECK (allow_direct_write IN (0, 1)),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT,
  FOREIGN KEY (grant_id) REFERENCES mcp_grants(grant_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES mcp_users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mcp_connections_user ON mcp_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_mcp_connections_token ON mcp_connections(token_hash);

CREATE TABLE IF NOT EXISTS mcp_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mcp_audit_log (
  audit_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  connection_id TEXT,
  client_name TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  scope_used TEXT,
  risk TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ok', 'proposed', 'denied', 'error')),
  entity_ids_json TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  note TEXT,
  FOREIGN KEY (user_id) REFERENCES mcp_users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mcp_audit_user_ts ON mcp_audit_log(user_id, timestamp DESC);

-- Scoped snapshots synced ONLY when user opts into 'scoped-mcp-cloud' (purged on opt-out or account delete)
CREATE TABLE IF NOT EXISTS mcp_scoped_snapshots (
  user_id TEXT NOT NULL,
  namespace TEXT NOT NULL CHECK (namespace IN ('profile', 'routines', 'program', 'customExercises', 'historySummary', 'proposals', 'undoReceipts')),
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, namespace),
  FOREIGN KEY (user_id) REFERENCES mcp_users(user_id) ON DELETE CASCADE
);
