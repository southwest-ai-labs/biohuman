# BioHuman MCP Worker — Deployment Checklist (Opt-in Only)

This checklist is for the owner to provision and deploy the **optional, isolated** MCP Worker (`biohuman-mcp`) when choosing to enable account-backed MCP access. It is **never** required for the offline-first PWA.

## Isolation Guardrails (Read First)

- [ ] Keep the root `wrangler.toml` **untouched** (0 bindings; `src/wrangler.test.ts` pins this).
- [ ] Use a **dedicated** D1 database (`biohuman-mcp`) exclusively for auth metadata, hashed tokens, grants, revocable connections, rate limits, audit log, and opt-in scoped snapshots. Never reuse a shared SWAL app database.
- [ ] Never commit API tokens, OAuth client secrets, or user keys. (`database_id` is a resource identifier, not a secret, and is set in `workers/mcp/wrangler.toml` for deployment.)
- [ ] Do not store plaintext tokens, Strava credentials, vault passphrases, or medical records in D1.
- [ ] All commands below run from the repository root (`E:\proyectosSWAL\apps\biohuman`).

## Prerequisites

- [ ] Cloudflare account authenticated locally:
  ```bash
  npx wrangler login
  npx wrangler whoami
  ```
- [ ] Node.js 22+ / Wrangler 4.x available (`npx wrangler --version`).
- [ ] For the custom domain route, the `swal.network` zone must be active in the same Cloudflare account.
- [ ] Confirm the worker currently builds cleanly before provisioning:
  ```bash
  npx wrangler deploy --dry-run -c workers/mcp/wrangler.toml
  ```
  Expected: bundle compiles and exits with code 0. `No bindings found.` is expected until the D1 binding below is uncommented.

## 1. Create the Dedicated D1 Database

```bash
npx wrangler d1 create biohuman-mcp
```

- [ ] Copy the returned `database_id` (UUID).
- [ ] Verify the database exists:
  ```bash
  npx wrangler d1 list
  ```

## 2. Wire the Isolated Worker Config

Edit **only** `workers/mcp/wrangler.toml` (not the root `wrangler.toml`):

- [ ] Uncomment the D1 binding block and replace the placeholder ID:
  ```toml
  [[d1_databases]]
  binding = "MCP_DB"
  database_name = "biohuman-mcp"
  database_id = "<PASTE_DEDICATED_D1_DATABASE_ID>"
  ```
- [ ] Uncomment the custom domain route (required to expose the worker because `workers_dev = false` and `preview_urls = false`):
  ```toml
  routes = [{ pattern = "mcp.biohuman.swal.network", custom_domain = true }]
  ```
- [ ] Confirm `main = "index.ts"` and `compatibility_flags = ["nodejs_compat"]` remain set.
- [ ] Re-run the dry-run and confirm the `MCP_DB` D1 binding is now detected:
  ```bash
  npx wrangler deploy --dry-run -c workers/mcp/wrangler.toml
  ```

## 3. Apply the D1 Migration

The migration is idempotent (`CREATE TABLE/INDEX IF NOT EXISTS`) and creates 8 tables plus 6 explicit indexes.

### Local development database

```bash
npx wrangler d1 execute biohuman-mcp --local --file=migrations/mcp-0001.sql -c workers/mcp/wrangler.toml
```

### Remote production database (only after explicit approval to provision)

```bash
npx wrangler d1 execute biohuman-mcp --remote --file=migrations/mcp-0001.sql -c workers/mcp/wrangler.toml
```

- [ ] Verify tables exist remotely:
  ```bash
  npx wrangler d1 execute biohuman-mcp --remote --command="SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name" -c workers/mcp/wrangler.toml
  ```
  Expected tables: `mcp_audit_log`, `mcp_connections`, `mcp_grants`, `mcp_oauth_codes`, `mcp_passkeys`, `mcp_rate_limits`, `mcp_scoped_snapshots`, `mcp_users`.

## 4. Configure Secrets / Vars

The current Worker runtime (`workers/mcp/index.ts`) has **no mandatory secret bindings**:

- OAuth authorization codes and connection tokens are generated server-side and stored only as SHA-256 hashes in D1. No signing secret or client secret is required for the current opaque-token flow.
- The stateless BYOK proxy module (`workers/mcp/byok-proxy.ts`) stores no keys or request bodies and is not wired into `index.ts` yet; no API keys belong in this Worker.
- `MCP_ISSUER_URL` is **optional**. If unset, the Worker defaults to `${request url protocol}//${request url host}` (correct for `https://mcp.biohuman.swal.network`). Set it only if the public issuer differs from the request host.

Optional — set issuer URL as a plain var in `workers/mcp/wrangler.toml`:

```toml
[vars]
MCP_ISSUER_URL = "https://mcp.biohuman.swal.network"
```

Or, if you prefer injecting it at deploy time:

```bash
npx wrangler secret put MCP_ISSUER_URL -c workers/mcp/wrangler.toml
```

- [ ] Confirm no secrets are committed to the repository (`.dev.vars`, `.env`, or tokens in `wrangler.toml`).
- [ ] If any future optional secret is added to the Worker, provision it only via:
  ```bash
  npx wrangler secret put <SECRET_NAME> -c workers/mcp/wrangler.toml
  ```

## 5. Deploy the Isolated Worker

```bash
npx wrangler deploy -c workers/mcp/wrangler.toml
```

- [ ] Confirm the deployment output shows:
  - Worker name `biohuman-mcp`
  - D1 binding `MCP_DB` -> `biohuman-mcp`
  - Custom domain `mcp.biohuman.swal.network` (if route enabled)
- [ ] Confirm the root Worker (`biohuman`) was **not** redeployed by this command and root `wrangler.toml` still has zero bindings.

## 6. Post-Deploy Verification

- [ ] Health check:
  ```bash
  curl -sS https://mcp.biohuman.swal.network/health
  ```
  Expected: `{"ok":true,"service":"biohuman-mcp","configured":true}` (HTTP 200). A `503` with `configured:false` means the `MCP_DB` binding is not wired.

- [ ] OAuth 2.1 authorization server metadata (PKCE S256):
  ```bash
  curl -sS https://mcp.biohuman.swal.network/.well-known/oauth-authorization-server
  ```
  Expected: JSON metadata advertising the issuer, authorization/token endpoints, and `S256` PKCE support.

- [ ] Protected resource metadata:
  ```bash
  curl -sS https://mcp.biohuman.swal.network/.well-known/oauth-protected-resource
  ```
  Expected: JSON metadata describing the protected MCP resource and required bearer auth.

- [ ] Token endpoint rejects malformed/non-authorization-code grants:
  ```bash
  curl -sS -X POST https://mcp.biohuman.swal.network/oauth/token \
    -H "content-type: application/json" \
    -d '{"grant_type":"client_credentials"}'
  ```
  Expected: HTTP 400 `{"error":"unsupported_grant_type"}` (no secrets/tokens leaked).

- [ ] MCP endpoint rejects invalid JSON-RPC / missing bearer token:
  ```bash
  curl -sS -X POST https://mcp.biohuman.swal.network/mcp \
    -H "content-type: application/json" \
    -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
  ```
  Expected: HTTP 401/400 JSON-RPC error; unauthorized requests must not return data.

- [ ] Unknown paths return HTTP 404 `{"error":"not_found"}`.

- [ ] Optional local smoke test before/without deploying:
  ```bash
  npx wrangler dev -c workers/mcp/wrangler.toml
  ```
  Then repeat the `/health` and `/.well-known/*` checks against `http://localhost:8787`.

## Optional Rollback / Disable

- [ ] To disable access without deleting data: remove the custom domain route and redeploy, or revoke connections/grants in D1.
- [ ] To fully remove remote resources (explicit owner action only): `npx wrangler delete -c workers/mcp/wrangler.toml` and delete the dedicated `biohuman-mcp` D1 database from the Cloudflare dashboard.
