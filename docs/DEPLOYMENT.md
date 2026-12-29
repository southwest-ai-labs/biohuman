# Biohuman production deployment — 2026-11-03

URL: https://biohuman.swal.network

- Worker: `biohuman` (existing service, custom domain preserved).
- Version: `f3751cc5-4425-436e-9476-38aaf50df1ac`, 100% traffic.
- Deployment: `c4143cd2-ec5f-4e87-9f62-e7e48e7dcdc5` at `2026-11-03T15:49:05.573387Z`.
- Previous version for rollback: `e9b35dc9-dc8c-4ee5-a960-bc84f062b384`.
- Source: working tree of `feat/biohuman-calisthenics-strava`, base `dae5a5d`. Not a commit/tag claim: changes remain uncommitted; no push or merge was performed.

## Existing SWAL / Gemini / Antigravity procedure applied

Reviewed canonical Hermes-backed `cloudflare-deploy-protocol`, `swal-deploy`, `cloudflare`, `wrangler` and the Antigravity CLI/skills layout. These specify local verification, generated Astro Worker config, credential injection, the requested custom domain, public smoke and rollback. The deployment was executed directly with Wrangler; no Gemini generation or model invocation was needed or claimed.

Authentication came from the existing `CLOUDFLARE_API_TOKEN` entry in `~/.hermes/.env`. Its value never entered source, command arguments, documentation or conversation output. The token was verified active; the zone account and existing domain/service mapping were checked before publishing. The local wrapper loads only this credential into the deployment subprocess environment and redacts it from captured output.

Existing inventory: 41 Workers. No new Worker, cron, KV, D1 or R2 resource was created. Existing bindings were only `ASSETS` and `IMAGES`, matching the generated build. `--keep-vars` preserves dashboard variables; no secrets were added or replaced. Only 320 changed/new assets were uploaded; the existing illustrations were reused.

## Reproduce

Use the installed dependencies and local Wrangler 4.127.1; no automatic package download is performed by the wrapper.

```sh
xavier exec "pnpm exec vitest run --maxWorkers=2"
xavier exec "pnpm run type-check"
CI=true xavier exec "pnpm run build"
xavier exec "pnpm run test:e2e"
python3 scripts/deploy-with-hermes.py --dry-run
python3 scripts/deploy-with-hermes.py --deploy
```

The wrapper verifies an active token, the account owning `swal.network`, the existing `biohuman.swal.network` → `biohuman` mapping, expected built name/domain, complete artifact and source freshness. It deploys `dist/server/wrangler.json`, never the source TOML or a Pages project. It refuses implicit domain reassignment and pins the account discovered from the zone.

## Rollback

Only if a verified production regression requires it:

```sh
python3 scripts/deploy-with-hermes.py --rollback e9b35dc9-dc8c-4ee5-a960-bc84f062b384
```

Then repeat public HTTP and browser verification. No rollback was executed.

## Verification

Fresh preflight: 722 unit/integration tests, 10 Chromium E2E journeys, typecheck and build passed (Astro zero errors/warnings). Wrangler dry run passed before real deployment. Cloudflare deployment API confirmed the immutable version and 100% traffic.

Public HTTP smoke: all 11 paths returned 200: `/`, `/rutinas`, `/entrenar`, `/historial`, `/actividades`, `/intercambio`, `/ajustes`, `/privacidad`, `/manifest.json`, `/sw.js`, `/api/strava/status`. Portada SHA256 matched the local published artifact. Public Strava status returns `{"configured":false,"connected":false}` with `Cache-Control: no-store`.

Browser checked library, new calisthenics template controls, training screen, encrypted-backup controls, progress and optional Strava screen. Zero page/console errors, zero failed responses, no horizontal overflow at width390. Screenshots: ignored `test-results/deployed-routines-desktop.png`, `deployed-history-mobile.png`, `deployed-strava-mobile.png`. Browser service-worker registration was blocked for this bounded public smoke to avoid downloading the full precache; offline behavior was covered by local E2E and production SW content was HTTP-checked.

The first Python urllib HTTP smoke received 403 responses; curl and real Chromium both returned the actual deployed application. No WAF settings were weakened and no cached/archive copy was used as production evidence.

## Still separate from deployment

Cloudflare deployment authorization is not Strava OAuth authorization. No Strava settings/secrets or dedicated D1 binding existed on the target Worker. Those remain optional activation work described in `STRAVA.md`; no real account grant, activity read or publication is claimed. Local training/progress/backups are available immediately on the deployed domain. Physical iPhone/Safari acceptance remains pending.

## Subsequent Wave 1 release

The later committed Wave 1 update is also live on the same existing Worker and custom domain.

- Source commit: `158571bbde1eccb50220c387830d0e46b8850eae` (`feat/biohuman-calisthenics-strava`, PR #42).
- Worker version: `84eb8f1d-ec0a-4316-94e3-92c8086b27c1`, 100% traffic; Cloudflare deployment record `2026-11-03T22:03:01Z`.
- Previous Worker version for rollback: `f3751cc5-4425-436e-9476-38aaf50df1ac`.
- Deployment command: `wrangler deploy --config dist/server/wrangler.json`; the Wrangler dry run passed first. No new Worker or data resources were created.
- Post-deploy smoke returned HTTP 200 for `/`, `/entrenar`, `/rutinas`, `/historial` and `/privacidad`. The initial Python request without a browser User-Agent was denied by Cloudflare with error 1010; the same requests with a standard browser User-Agent succeeded. No security rules were relaxed.
- Wave 1 source gates at this commit: 747 unit/integration tests, 11 Chromium E2E, type-check, Astro check and production build passed. Manual iPhone/Safari and Android acceptance is still pending.
- PR #42 remains draft; its GitHub CI did not start because the account Actions budget prevents further use. No paid CI usage was enabled.

Wave 2 changes in the local checkout are not part of this deployment.
