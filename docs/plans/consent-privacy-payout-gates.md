# BioHuman — consent, privacy, and payout gates

Status: **documented 2026-11-04; all gates below are pending human approval.**  
This document is the release gate for any Wave 3 real-data publish, and it records
that Wave 4 (group events, forums, moderation) and Wave 5 (governance, research,
SWAL rewards publishing and payouts) remain gated. It is referenced by the Wave 3
manifest in `docs/plans/remaining-waves-manifests.md` and by
`docs/plans/wave3-threat-model.md`.

Companion documents:
- `docs/plans/product-waves.md` — wave scope and exit gates.
- `docs/plans/wave2-threat-model.md` — community identity and group-activity model.
- `docs/plans/wave3-threat-model.md` — opt-in metric sharing and leaderboard model.
- `docs/VERIFICATION.md` — local verification evidence.

Non-negotiable baseline (applies to every wave):
- Default workout, body, Strava and note data stays on the device.
- No health payload is sent to Xavier, Edge Mesh, public channels or chain.
- No merge, deploy, real-data publish, payout or resource provisioning happens as a
  side effect of a wave. GitHub Actions remain blocked by the account budget; local
  `xavier exec` gates are the evidence.

## 1. Wave 3 — consent requirements before any real-data publish

Wave 3 may share only the closed metric catalogue (`handstand-best-seconds`,
`sessions-this-week`, `plan-adherence-pct`) and only through `publishableShare()`.
Before any of it leaves a device, all of the following must hold:

1. **Informed, granular consent.** A `share_consent` record exists with an explicit
   audience (`self` / `invited` / `group`; `public` rejected at validation), the
   exact metric list, a described period of 7–90 days, a window of 1–90 days
   re-validated on read, and an opaque `audienceId` for `invited`/`group`.
2. **No default sharing.** Every new consent defaults to `self`, whose projection is
   `null`. `discoverable` defaults to `false`, `allowInvitations` to `nobody`.
3. **Revocation is a record, not a delete.** `revokeShareConsent` sets `revokedAt`
   and keeps the row; `visibleEntries` drops the row because its `consentId` is no
   longer active. Expiry (1–90 days, validated on re-read) has the same effect.
4. **Erasure is explicit and confirmed.** `forgetSharing()` deletes only the sharing
   layer (`biohuman-sharing-v1`); a blocked deletion rejects instead of reporting
   success. A blocked erase never claims success.
5. **One metric per consent by default** (residual risk: correlation across
   metrics). The UI must show the union of metrics before publishing.
6. **Pseudonym, never a name.** The leaderboard shows the community alias chosen in
   Wave 2, never a real name, health id, body metric, route or session.
7. **Timestamp caution.** A row carries `at`; publishing the value without the
   timestamp is the safer default (inference from timing, residual risk).

## 2. Wave 3 — abuse-control requirements

1. **Rate limiting** must exist with transport (Wave 3 adapter). None exists today;
   impossible to hit locally.
2. **Reporting channel** with a defined recipient and SLA. Wave 2's report queue is
   local-only and must not be described as "reported to someone".
3. **Takedown and appeal path** documented and rehearsed before any public audience.
4. **`public` audience stays rejected** until abuse controls and moderation exist
   (Wave 4). `createLeaderboardEntry` requires `audience === 'group'`.
5. **Hide/retire/ocultar** controls for ranking rows, reversible locally
   (`hideEntry` / `showEntry`), with consent untouched.
6. **Cross-audience isolation.** `visibleEntries` requires an exact `audienceId`
   match; rows never mix across group destinations.
7. **No fabricated consent replay.** Strict record validator: id format, version,
   keys, period 7–90, window 1–90 days on re-read.

## 3. Wave 3 — independent privacy review requirements

The adapter must not be written before the human privacy review of
`docs/plans/wave3-threat-model.md` is recorded. Required before any real-data
publish:

1. A person reads `docs/plans/wave3-threat-model.md` §5–§7 and either accepts the
   residual risks (alias stability, correlation across metrics, inference from
   timing, no rate limiting/abuse channel, no transport/cross-device enforcement)
   or opens findings.
2. Re-identification review: aggregation thresholds, cohort minimums, statistical
   controls; no individual health history published or sold.
3. Verification that the ledger / Edge Mesh payload contains no health data
   (structural: closed metric catalogue, `validateShareValues`, unknown-key
   rejection, boundary scan for health-store imports and network calls).
4. Human review of the Wave 2 threat model (`docs/plans/wave2-threat-model.md`
   §5–§7) recorded first — Wave 3 cannot start until that is accepted or findings
   resolved.
5. Owner device acceptance for Wave 1 (sustained real use, Safari/iPhone and
   Android manual review, screen-reader pass) recorded as a non-blocking pending
   gate, not treated as a blocker for documentation work.

Gate status for Wave 3 transport (from `docs/plans/wave3-threat-model.md` §6):

| Gate item | Status |
|---|---|
| Consent record + projection + ranking model, tested locally | Done as a local model only |
| Transport hard-off by default (`publicationAllowed()`) | Done |
| Canonical Edge Mesh adapter (`@swal/edge-mesh/web`) | Not started — dependency not installed |
| Views (`/compartir`, `/liderazgo`) | Not started |
| Independent human privacy review | **Pending** |
| Abuse controls, moderation channel, rate limits (`public`) | **Pending — Wave 4** |
| Owner device acceptance + Wave 2 human review | **Pending** |

## 4. Wave 4 — group events, forums, and moderation (gated)

Wave 4 does not start until the Wave 3 gate immediately before it is documented as
approved. It remains gated by all of the following:

1. **Moderation operations assigned** with owners, not just UI.
2. **Secure reporting channel** for denunciations (not a local-only queue).
3. **Published policy** and community rules.
4. **Appeal / takedown process rehearsed** (not only designed).
5. **Independent exposure audit** of inference and privacy risks.
6. **Rate limiting, anti-spam, takedown and SLA** with responsible owners.
7. **No public audience** until the above pass; until then only local
   preview / non-indexable surfaces.

Until the gate passes: preview local only, no indexable public surfaces, no
real group/invitation/RSVP transport.

## 5. Wave 5 — governance, research, and SWAL rewards (gated)

Wave 5 does not start until Waves 1–4 are closed and security, privacy, ethics and
legal review of the program are approved. Publishing and payouts remain gated by:

1. **Legal / ethics review** of any research program.
2. **Privacy / re-identification audit** of cohort exports.
3. **Security review** of the economic adapter and ledger.
4. **Approved economic rules** (idempotent, auditable, revocable payments).
5. **Contingency plan** approved and documented.
6. **No research with participants, no cohort export, no rewards tied to real data**
   until the gate passes.
7. **Ledger contains no health data** — verified structurally and by audit; rewards
   are tied to approved events/policies, never to health records.

## 6. Non-blocking pending gates (recorded, not blockers for this document)

| Gate | Status | Notes |
|---|---|---|
| Wave 1 owner sustained use | Pending | Real-device use by owner |
| Wave 1 manual Safari/iPhone + Android review | Pending | |
| Wave 1 screen-reader pass | Pending | vision model unavailable in this env |
| Wave 2 human privacy review of `wave2-threat-model.md` | Pending | Accept six residual risks or open findings |
| Wave 2 visual review | Pending | screenshots exist for human review |
| GitHub Actions budget | Blocked (account budget) | Local `xavier exec` gates are the evidence; no paid usage |
| Jules session 12718037566457735302 | Terminal COMPLETED, no PR | Must not be restarted |
| PR #42 | OPEN / DRAFT | Must not be merged by automation |

## 7. Reference

- Wave 3 manifest: `docs/plans/remaining-waves-manifests.md` (§Wave 3 and
  §"Wave 3 — manifiesto de ejecución").
- Wave 3 threat model: `docs/plans/wave3-threat-model.md`.
- Wave 2 threat model: `docs/plans/wave2-threat-model.md`.
- Product waves: `docs/plans/product-waves.md`.
- Verification evidence: `docs/VERIFICATION.md`.
