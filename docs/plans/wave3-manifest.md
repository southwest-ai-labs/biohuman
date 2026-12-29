# BioHuman — Wave 3 manifest: canonical Edge Mesh opt-in sharing and public leaderboard

Status: **drafted 2026-11-04 (task t_cb322e27). Local model already shipped behind the gate;
transport, adapter, views and human privacy review remain pending.**
Owner of record: repository owner (iberi22 / Brahyan Belalcazar).
Companion documents:
- `docs/plans/product-waves.md` (Wave 3 scope and exit gate)
- `docs/plans/remaining-waves-manifests.md` (multi-wave manifests and execution order)
- `docs/plans/wave3-threat-model.md` (threat model and residual risks)
- `docs/plans/consent-privacy-payout-gates.md` (consent, abuse and privacy gates)
- `docs/VERIFICATION.md` (local verification evidence)

## 1. Goal

Allow a person to share one derived metric at a time with an audience they choose, for a
bounded window they control, with explicit revocation — while keeping workout, body, Strava
and note data on the device by default. The public leaderboard shows only challenge
metrics, a Wave 2 pseudonym and nothing identifiable.

Wave 3 is the first wave that can move data off the device. It is therefore the first wave
that needs a hard disabled-by-default flag, a consent flow, abuse controls and an
independent privacy review before any real user data is published.

## 2. Scope

In scope (local, gated):
- Opt-in sharing of a closed metric catalogue (`handstand-best-seconds`,
  `sessions-this-week`, `plan-adherence-pct`) through `publishableShare()`.
- Consent record with audience, metric list, period, window, revocation and expiry.
- Local leaderboard model with pseudonym, hiding, retirement on revocation/expiry.
- Hard transport gate that is off unless two explicit build/runtime flags are set.
- Canonical Edge Mesh adapter (transport) and views `/compartir`, `/liderazgo`.

Out of scope (gated behind later waves or human approval):
- Publishing with real data, opening a public audience, exporting cohorts.
- Forums, moderation, group events (Wave 4).
- Governance, research, SWAL rewards and payouts (Wave 5).
- Changing the personal training/Strava flow, syncing full sessions, weight, routes,
  notes or history.
- Any health identifier, body metric, diagnosis, route or session record leaving the device.

## 3. Hard disabled-by-default flag

No module opens a connection on import. The transport gate is `publicationAllowed()`,
which is `false` unless all of the following hold:

| Piece | Name | Default | Effect when missing or invalid |
|---|---|---|---|
| Build/runtime flag | `PUBLIC_EDGE_MESH_ENABLED` | unset = off | `meshEnabled()` returns `false`; no peer is constructed |
| Signaling URL | `PUBLIC_EDGE_MESH_SIGNALING_URL` | unset = off | adapter refuses to build a peer; explicit error, no silent fallback |
| Consent record | `share_consent` in `biohuman-sharing-v1` | absent = nothing shared | `shareProjection()` returns `null`; UI shows the empty state |

Rules:
- The flag is read per call, never cached, so importing `src/lib/domain/sharing.ts` opens
  nothing.
- `publishableShare()` is the single adapter entry point and returns `null` while any gate
  is closed. An adapter cannot publish by accident.
- `public` audience is rejected at validation until Wave 4 supplies abuse controls.
- Default audience for every new consent is `self`, whose projection is `null`.

## 4. File ownership

| File | Owner | Purpose | Status |
|---|---|---|---|
| `src/lib/domain/sharing.ts` | Wave 3 domain | Closed metric catalogue, consent record, projection, transport gate | Done (local model) |
| `src/lib/domain/leaderboard.ts` | Wave 3 domain | Challenge metrics, pseudonym rows, hiding, retirement | Done (local model) |
| `src/lib/store/sharing.ts` | Wave 3 store | Own database `biohuman-sharing-v1`, strict validators, erase | Done (local model) |
| `src/lib/edgeMesh/` | Wave 3 adapter | Single adapter over `@swal/edge-mesh/web`; consumes `publishableShare()` only | Not started (dependency not installed) |
| `src/pages/compartir.astro` | Wave 3 UI | Consent + sharing surface | Not started |
| `src/pages/liderazgo.astro` | Wave 3 UI | Leaderboard surface | Not started |
| `src/components/sharing/` | Wave 3 UI | Sharing components built on `src/components/ui/` and `@swal/ui` | Not started |
| `docs/plans/wave3-threat-model.md` | Wave 3 docs | Permissions, threats, residual risks, gate status | Done |
| `docs/plans/consent-privacy-payout-gates.md` | Wave 3 docs | Consent, abuse and privacy gates | Done |
| `docs/plans/wave3-manifest.md` | Wave 3 docs | This manifest | Done |
| Tests: `sharing.test.ts`, `leaderboard.test.ts`, `sharing-boundary.test.ts`, `store/sharing.test.ts` | Wave 3 QA | Domain, store, boundary guards | Done (850+ tests) |

UI rule: all Wave 3 surfaces use `@swal/ui` components and tokens plus the shared
primitives in `src/components/ui/` (`Panel`, `Status`, `EmptyState`, `Field`,
`ConfirmDialog`). No ad-hoc styling that bypasses the shared system.

Transport rule: social features use the canonical Edge Mesh core only through the
`src/lib/edgeMesh/` adapter importing `@swal/edge-mesh/web`. The legacy `src/lib/mesh.ts`
bus is never imported by a Wave 3 surface. The adapter package is
`@swal/edge-mesh@0.1.1` (Apache-2.0, exports `.`, `./web`, `./web/trust`, `./web/oplog`,
`./web/merge`); it is not installed yet and must be added in an isolated commit.

## 5. Consent flow

1. A person opens the sharing surface. Nothing is shared: default audience is `self`,
   whose projection is `null`.
2. They pick an audience (`self` / `invited` / `group`; `public` rejected until Wave 4),
   an opaque `audienceId` for `invited`/`group`, a metric subset of the closed catalogue,
   a described period of 7-90 days and a window of 1-90 days re-validated on read.
3. The UI shows the union of metrics before confirming (correlation residual risk).
4. `createShareConsent` validates the record; the store persists it in
   `biohuman-sharing-v1`, separate from `biohuman-v1` and `biohuman-community-v1`.
5. `shareProjection()` returns the allowlisted metrics only when the consent is active,
   not revoked and not expired. Values outside the metric bounds are rejected.
6. `publishableShare()` returns `null` unless the transport gate is open and the
   projection is non-null.
7. Revocation sets `revokedAt` and keeps the row as a record; `visibleEntries` drops the
   row because its `consentId` is no longer active. Expiry has the same effect.
8. Erasure deletes only the sharing layer (`biohuman-sharing-v1`); a blocked deletion
   rejects instead of reporting success.

## 6. Abuse controls

Present in the local model (Wave 2 baseline, carried into Wave 3):
- Invitation-only audiences; `public` rejected at creation.
- Expiry (1-90 days) and revocation, with status shown to the organizer.
- Blocking by alias with a reason; blocking gates this device's own invitations/RSVPs.
- Reporting by alias with a category; notes reject contact details.
- Capacity bounds (2-200), duration bounds (15-480 min), field length bounds.
- Alias charset and length bounds; no legal names, no contact details, no coordinates.
- `createLeaderboardEntry` requires `audience === 'group'`, so an invited share can never
  become a public ranking.
- `visibleEntries` requires an exact `audienceId` match; rows never mix across destinations.
- Strict record validators reject unknown keys, bad ids and out-of-range windows on re-read.

Pending (Wave 4, required before any public audience):
- Rate limiting with transport.
- Reporting channel with a defined recipient and SLA.
- Takedown and appeal path documented and rehearsed.
- Moderation operations with owners, published policy, anti-spam.

## 7. Independent privacy review requirements

The adapter must not be written before the human privacy review of
`docs/plans/wave3-threat-model.md` is recorded. Required before any real-data publish:

1. A person reads `docs/plans/wave3-threat-model.md` sections 5-7 and either accepts the
   residual risks (alias stability, correlation across metrics, inference from timing, no
   rate limiting/abuse channel, no transport/cross-device enforcement) or opens findings.
2. Re-identification review: aggregation thresholds, cohort minimums, statistical controls;
   no individual health history published or sold.
3. Structural verification that the Edge Mesh payload contains no health data: closed metric
   catalogue, `validateShareValues`, unknown-key rejection, boundary scan for health-store
   imports and network calls.
4. Human review of the Wave 2 threat model (`docs/plans/wave2-threat-model.md` sections 5-7)
   recorded first.
5. Owner device acceptance for Wave 1 recorded as a non-blocking pending gate.

## 8. Measurable acceptance criteria

1. `@swal/edge-mesh/web` is used through the `src/lib/edgeMesh/` adapter; no screen or
   store imports the core directly.
2. The allowlist projection rejects non-approved health fields and cannot receive a full
   session object; the consent records audience, field, expiry and revocation.
3. Initial state is local only. The production build has transport off when the flag is
   missing or invalid and consent is absent; no module opens a connection on import.
4. Tests prove isolation between public/invited/self audiences, cross-authorization,
   expired/revoked invitation, offline operation, idempotent retry, visible conflict and
   verifiable deletion.
5. The leaderboard shows no weight, diagnoses, routes, full sessions or health identifiers.
   It includes withdrawal/hiding, reporting and an abuse limit before any public audience.
6. Instrumented E2E confirms zero outbound requests/frames before consent and that
   revoking consent stops new publications; screen-reader and mobile coverage reviewed.
7. `@swal/edge-mesh` is not adopted blindly: API, license, installed version/lockfile,
   approved signaling, Cloudflare/browser compatibility and a revocation plan are validated.
   No signaling server is invented.
8. No real user data is published; only local fixtures and deterministic loopback tests
   until the gate passes.

## 9. Verification commands

- `xavier exec "pnpm test"` — unit and integration suite.
- `xavier exec "pnpm run check"` — Astro check.
- `xavier exec "pnpm run type-check"` — TypeScript.
- `xavier exec "pnpm exec astro build"` — production build.
- `xavier exec "pnpm run test:e2e"` — Playwright journeys.
- `xavier exec "git diff --check"` — whitespace.

Boundary guards that must stay green:
- `src/lib/domain/sharing-boundary.test.ts` — no fetch/WebSocket/RTCPeerConnection,
  no `@swal/edge-mesh` import, no mesh/xavier import, no health-store import, one flag
  reader with no truthy fallback.
- `src/lib/domain/community-boundary.test.ts` — community layer stays local and independent.

## 10. Gate status

| Gate item | Status |
|---|---|
| Consent record + projection + ranking model (local) | Done — local model only; 850+ tests |
| Transport hard-off by default (`publicationAllowed()`) | Done |
| Canonical Edge Mesh adapter (`@swal/edge-mesh/web`) | Not started — dependency not installed |
| Views (`/compartir`, `/liderazgo`) | Not started |
| Independent human privacy review | Pending |
| Abuse controls, moderation channel, rate limits (`public`) | Pending — Wave 4 |
| Owner device acceptance + Wave 2 human review | Pending |

## 11. References

- Wave 3 execution manifest (multi-wave): `docs/plans/remaining-waves-manifests.md`
  section "Wave 3 — manifiesto de ejecucion".
- Wave 3 threat model: `docs/plans/wave3-threat-model.md`.
- Consent, privacy and payout gates: `docs/plans/consent-privacy-payout-gates.md`.
- Product waves: `docs/plans/product-waves.md`.
- Verification evidence: `docs/VERIFICATION.md`.
