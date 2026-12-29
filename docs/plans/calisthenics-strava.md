# Biohuman personal training and Strava delivery

User-approved specification: implement the audit plan from 2026-11-03. Personal use first; force and skills (pull-ups, dips, L-sit, handstand); separate Strava activity view, refresh on opening and manually, explicit publication only. Training stays offline-first. No permanent Strava archive, no Strava data in analytics, backups, logs, or Xavier.

## Work and shared interfaces
| Task | Produces | Consumer / decision |
| --- | --- | --- |
| Storage | canonical v2 repo, validated encrypted full backup | UI must switch all health writes together; legacy files remain only for compatibility/tests |
| Calisthenics | v2 metrics, suggestions, skill templates and progress component | UI passes canonical sessions and current preferences |
| Strava | server API, migrations, isolated client component | UI mounts view and passes only confirmed publication payloads |
| Integration | live v2 UI, durable session draft, correction/deletion/cancellation | existing health contract remains export format, never canonical storage |
| Verification | regression/E2E/security tests, ledger reconciliation | never claim credentials/account or physical-device checks that were not run |

## Decisions
- Ruling: implement in a feature branch in the existing checkout; preserve pre-existing untracked ecosystem files. No merge, push, deployment, or external resource provisioning is part of this working-tree delivery.
- Ruling: Strava remains optional when D1/secrets are unconfigured; local training must build and function without them. Document exact activation steps. Do not inspect secrets.
- Ruling: use existing v2 model/repository and encryption primitives, not a parallel health store. Test data loss, stale revisions, and import/restore validation.
- Ruling: real Safari/iPhone and real-account OAuth require those environments; report them as pending without inflating GitCore percentages.

## Acceptance
Persist all active notes/effort, edit/remove sets, cancel safely, atomic revision-checked finish. Safe optional fields/unknown refs. Canonical v2 migration and cross-tab conflict protection. Encrypted full backup/restore. Bodyweight, duration, external load and assistance metrics, skill goals and consented progression, bodyweight history and timezone grouping. Strava OAuth/read/publication/disconnect with secure sessions, encrypted credentials, deduplication, rate handling and transient isolated display. Fresh unit/type/build/E2E results and accurate feature evidence.

## Progress
- Baseline: audit 673 unit/integration tests and 3 Playwright E2E passing, working-tree head dae5a5d. Known optional-energy render crash and draft loss reproduced during audit.

- Storage: canonical v2 live integration, migrations, atomic finish/import/recovery, persistent revision clock; full encrypted backup and strict validators implemented and tested.
- Calisthenics: reps/load/assistance/holds, own-record goals/trends, previous sets, accepted proposals and explicit templates wired.
- Strava: optional isolated UI and Worker API with encrypted credentials and secure OAuth/refresh/publication/revocation; docs specify unconfigured external dependencies.
- Independent task reviews completed; findings fixed via regression tests and scoped security review found no residual P1/P2 in OAuth fixes.
- Verification: 722 unit/integration tests and 10 Chromium E2E pass; typecheck/build pass; actual local Worker inert API smoke passed; visual review underway.
- Ruling: full native backup may carry native IDs/custom refs that cannot be represented in SWAL v1. Portable projection skips nonrepresentable sessions with a visible recommendation to use full backup rather than crashing application rendering.
- Ruling: unsupported rich side/drop/cluster set correction is rejected rather than deleting unknown recorded detail; normal warmup metadata/timestamps are preserved.
- Ruling: Strava start_date_local receives UTC-shaped local wall time from explicit session timezone. Preview discloses that it must match athlete profile. Original actual instant remains for reconciliation.
- Ruling: three observed full-suite timeouts came from CPU contention while Chromium was running. Bounded two-worker unit suite passed; verification commands are sequential for final claims.

- Deployment follow-up explicitly authorized by the user: reviewed Hermes/Antigravity deployment skills and used Hermes Cloudflare token in environment only. Updated existing biohuman Worker at requested biohuman.swal.network; 722 unit +10 E2E/type/build preflight, 11 HTTP and real Chromium public checks passed. Cloudflare version f3751cc5-4425-436e-9476-38aaf50df1ac. No Git push/merge or Strava activation. See docs/DEPLOYMENT.md.
