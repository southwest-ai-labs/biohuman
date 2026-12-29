# Optional Strava integration

The local training app works without Strava bindings or secrets. No OAuth or activity API becomes available until configuration is complete. The webhook verification handshake alone is available before a subscription ID is supplied, so registration can finish. No account connection, publication, deployment or database provisioning was performed as part of this delivery.

## Activation (operator)

1. Create a Strava API application at https://www.strava.com/settings/api. Set its Authorization Callback Domain to the public app hostname (no path). Use an HTTPS origin, never a preview domain shared with another app. Review Strava's current developer agreement, branding requirements and capacity approval before public release.
2. Create a dedicated Cloudflare D1 database with the operator's usual process. Add an optional `[[d1_databases]]` binding to `wrangler.toml` named `STRAVA_DB`, using that database's name and ID. Set `migrations_dir = "migrations"`. Do not add a KV binding. Example:

   ```toml
   [[d1_databases]]
   binding = "STRAVA_DB"
   database_name = "biohuman-strava"
   database_id = "<actual-id-from-cloudflare>"
   migrations_dir = "migrations"
   ```

3. Apply the SQL once before enabling credentials (use your real database name):

   ```sh
   xavier exec "wrangler d1 execute biohuman-strava --remote --file=migrations/strava-0001.sql"
   ```

   For local D1 testing replace `--remote` with `--local`; use an HTTPS development origin and a dedicated test application. Never copy production credentials into source control. This integration uses the same structural D1 API as Workers, and Astro 7 / Cloudflare adapter 14 exposes bindings through `import { env } from 'cloudflare:workers'`.

4. Supply these Worker secrets with `wrangler secret put NAME` (interactive input, not command-line literals):

   - `STRAVA_CLIENT_ID`: API application's client ID.
   - `STRAVA_CLIENT_SECRET`: API application's client secret.
   - `STRAVA_TOKEN_KEY`: base64 encoding of exactly 32 cryptographically random bytes, kept stable across releases. Generate with `openssl rand -base64 32` in a private terminal. Rotating this key requires all athletes to disconnect/reconnect; old ciphertext is intentionally undecryptable.
   - `STRAVA_ORIGIN`: exact HTTPS origin, e.g. `https://biohuman.example`, no trailing slash or path.
   - `STRAVA_WEBHOOK_VERIFY_TOKEN`: independent random secret for the subscription verification handshake.
   - `STRAVA_WEBHOOK_SUBSCRIPTION_ID`: the ID returned by Strava after registering the subscription below. OAuth remains disabled until supplied.

5. Register the application's webhook subscription using Strava's subscription API, with callback URL `https://<origin>/api/strava/webhook` and the same verify token. The endpoint answers the documented `hub.mode=subscribe` challenge. The subscription ID is assigned by Strava; store it afterward as the secret above. Subscription creation is an external action and must be done deliberately by the operator. Strava allows one subscription per application: check any existing integration before replacing one. No worker cron or background activity sync is needed.
6. Deploy through the repository's approved process, then manually verify OAuth, read, optional private read, optional write, token expiry/refresh, disconnect and external revocation using a real test account. Check the callback is `/api/strava/callback` and returns to `/actividades`. Keep request/access logging redacted: callback URLs contain an authorization code and state; never log request queries, bodies, headers, response bodies or tokens. Strava bodies must never enter analytics, backups, session recording, Xavier, AI or aggregate dashboards. If infrastructure automatically backs up D1, exclude this credentials database or implement equivalent deletion/retention for its backups.

## Client contract

`StravaPanel.svelte` has props `language?: 'es' | 'en'` (default `es`), `publication?: { id, name, startedAt, elapsedSeconds, description? } | null`, and `closePublication?: () => void`. Mount it in the isolated activities screen; history can provide one explicitly selected local session. It never receives the health repository, stores Strava data in IndexedDB/localStorage, or emits Strava activity data to parents. Publication carries an explicit session timezone; the preview and Strava local wall time agree, and that timezone must match the athlete profile. A session can only be sent after the review button and a separate confirm button. Read grants default to `read,activity:read`; private read is a visible opt-in; write is a separate explicit authorization. Reauthorization intentionally reloads the page: select the history session again afterward.

Activities are fetched on mount/open and on manual refresh, default to 30 days, have UTC date filters (maximum 366-day range), and page 30 at a time until an empty page (short pages can still have successors). Only the current page lives in component memory, expires after 24 hours, and clears on closing, unmounting, disconnect or a provider auth rejection. There is no service-worker API cache and all endpoint responses are `no-store`. Browser memory from an already open tab cannot be remotely erased; an externally revoked connection clears on its next request or the 24-hour memory expiry, within the policy's 48-hour deletion window. Revocation webhooks delete server credentials, sessions, OAuth state and publication metadata immediately. Activity payloads are never persisted server-side.

## API and security

- `GET /api/strava/status`: configured/connected, granted scopes and per-session CSRF nonce; no athlete profile or tokens.
- `POST /connect`: JSON `{ includePrivate?: boolean, write?: boolean }`, same-origin check, existing-session CSRF if present; returns authorization URL and short-lived HttpOnly OAuth binding cookie.
- `GET /callback`: consumes the D1 state and cookie binding exactly once, verifies granted scopes, exchanges code on server, rejects changing athlete during reauthorization, encrypts credentials with AES-256-GCM and athlete-bound associated data, and creates a random HttpOnly/Secure/SameSite=Lax session. Session identifiers are hashed in D1; sessions last 30 days. Cookies have `/api/strava` path.
- `GET /activities?after=<epoch>&before=<epoch>&page=1`: server derives athlete only from session; allowlisted summary fields only.
- `POST /publish`: JSON session including optional `timeZone` (default UTC) plus `sportType: 'WeightTraining' | 'Workout'` and `confirmed: true`; requires session, same-origin and `x-strava-csrf`. Name max 100 chars, optional description max 1500, duration 1–604800 integer seconds. Date must parse and cannot be over five minutes in the future. All JSON writes are capped at 8 KB while streaming, including chunked requests.
- `POST /disconnect`: JSON `{}`, CSRF, best-effort provider deauthorization and unconditional local deletion. If Strava is unavailable the UI instructs the athlete to revoke BioHuman in Strava Settings → My Apps. No token is retained for retry.
- `GET/POST /webhook`: verification challenge and deletion-only athlete revocation events matching configured subscription ID. Other events are acknowledged without fetching or saving activities. Strava does not sign events; subscription matching is the provider's available check, not cryptographic sender authentication. Only deletion is allowed on this endpoint.

Refresh rotation uses a D1 conditional lease, rejects concurrent refresh with 409 / Retry-After, and persists new credentials before using the access token. A persisted refresh-started flag prevents reusing an old refresh token if the worker stops after Strava rotates it; an expired abandoned lease requires reconnect. The old refresh token is discarded if the refresh result is uncertain. If persistence fails after rotation, the old ciphertext is not used for activity access; reconnect may be required. API 401 erases local authorization data, 403 asks for scope authorization, 429 respects a persisted 15-minute/daily cooldown; responses expose fixed error codes and no provider response or credential details. A refresh in progress is never retried automatically by the component.

Each athlete/session hash gets a unique D1 publication row **before** the create call. A successful repeated request returns the original activity ID. Strava has no create idempotency key, so every failure after claiming the row is conservatively treated as uncertain: automatic creation never repeats. Repeating the explicit publication attempts reconciliation by looking near the session start and checking a deterministic BioHuman marker in activity descriptions (up to 30 candidates). A missing match stays blocked, even if the original request was rejected; verify manually in Strava. Markers do not include plaintext local session identifiers. A pending response is not a success claim. Deleting publication metadata on disconnect means deduplication does not survive disconnect/reconnect: check Strava before republishing an older session. Publication follows the athlete's Strava privacy defaults; this API does not override them.

## Verification and remaining operator checks

Unit tests exercise real SQLite schema and constraints, single-use OAuth state, cookie binding, CSRF/origin enforcement, encrypted athlete context, refresh serialization/persistence, request bounds, unconfigured behavior, publication uncertainty/deduplication, deletion and revocation. They use mocked HTTP responses, never real accounts. Run `xavier exec "pnpm test src/lib/strava"` and the repository check/build.

Real Cloudflare D1, HTTPS cookie behavior, Strava account grants/revocation, webhook delivery, production request-log settings, branding approval and actual publication require the operator's configured deployment and test account. No claim is made that these external checks ran locally.

Sources: [Strava authentication](https://developers.strava.com/docs/authentication/), [API reference](https://developers.strava.com/docs/reference/), [rate limits](https://developers.strava.com/docs/rate-limits/), [webhooks](https://developers.strava.com/docs/webhooks/), [API agreement](https://www.strava.com/legal/api). Policy decision for this delivery: no persistent activity archive, no AI or cross-athlete aggregate use, at most 24-hour transient display (stricter than seven-day maximum), revocation deletion within 48 hours.
