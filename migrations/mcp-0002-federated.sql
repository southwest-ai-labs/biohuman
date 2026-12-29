-- SWAL Per-App MCP Resource Server Schema (ADR-007)
-- ZERO user, passkey, or OAuth code tables: user identity lives EXCLUSIVELY in Central SWAL IdP (@swal/identity / id.swal.network).
-- Each app stores ONLY its own scoped snapshots, audit log, and fail-closed rate limit counters indexed by `swal_user_id`.

CREATE TABLE IF NOT EXISTS mcp_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mcp_audit_log (
  audit_id TEXT PRIMARY KEY,
  swal_user_id TEXT NOT NULL,
  connection_id TEXT,
  client_name TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  scope_used TEXT,
  risk TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ok', 'proposed', 'denied', 'error')),
  entity_ids_json TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  note TEXT
);

CREATE INDEX IF NOT EXISTS idx_mcp_res_audit_user_ts ON mcp_audit_log(swal_user_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS mcp_scoped_snapshots (
  swal_user_id TEXT NOT NULL,
  namespace TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (swal_user_id, namespace)
);
