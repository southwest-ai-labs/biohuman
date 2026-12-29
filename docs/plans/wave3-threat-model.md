# Wave 3 — threat model for opt-in metric sharing and the leaderboard

Status 2026-11-03: **implementation gate closed for transport**. The consent record, the projection
and the ranking model exist and are tested locally; nothing can be published, because no adapter is
attached and `publicationAllowed()` is false unless `PUBLIC_EDGE_MESH_ENABLED` is exactly `true`/`1`
**and** `PUBLIC_EDGE_MESH_SIGNALING_URL` is an explicit http(s) URL.

This document is a precondition for the *transport* half of Wave 3, not a pass for it. It answers
three questions the previous waves could not: what may leave the device, who may read it, and what
happens when the person changes their mind.

## 1. What may leave the device

A closed catalogue of derived numbers, never a record:

| Metric id | Bounds | Source on the device | What is *not* sent |
|---|---|---|---|
| `handstand-best-seconds` | 0.1–3600 s | `skill-measures` meta (Wave 1) | the date of each attempt, the series, any note |
| `sessions-this-week` | 0–50 | count of the person's own sessions | which sessions, durations, loads, exercises, notes, Strava ids |
| `plan-adherence-pct` | 0–100 | `planAdherence` (Wave 1) | the plan itself, equipment, goals, days |

Structural guarantees:

- `SHARE_METRICS` is a closed tuple; `validateShareMetrics` rejects anything else, so "add a metric"
  is a code change with a review, not a payload.
- `validateShareValues` refuses a value whose metric the consent did not list, and refuses values
  outside the metric's bounds. A metric can never be widened by the caller.
- `validateLeaderboardEntry` rejects unknown keys, so a raw session object (`weightKg`, `sessionId`,
  `notes`, coordinates) cannot become a row even if a caller tries.
- The sharing layer imports nothing from the health stores (`sharing-boundary.test.ts` scans the
  real sources: no `store/app`, `store/repo`, `store/db`, `skill-measures`, `training-plan`, no
  `mesh`, `xavier`, `strava`, no `fetch`/`WebSocket`/`RTCPeerConnection`).

## 2. Who may read it

| Consent audience | Projection | Appears in a leaderboard | Notes |
|---|---|---|---|
| `self` (default) | `null` | No | Local only. This is the state of every new consent until the person chooses otherwise |
| `invited` | allowlisted metrics plus opaque `audienceId` | **No** — `createLeaderboardEntry` refuses it | The future adapter must resolve the recipient and enforce membership |
| `group` | allowlisted metrics plus opaque `audienceId` | Yes, by pseudonym and that destination only | Needs a live consent; rows retire with it; `visibleEntries` filters by destination |
| `public` | rejected at validation | — | Requires moderation, rate limits, takedown and an appeal path: Wave 4 |

The pseudonym is the community alias from Wave 2 (`src/lib/domain/community.ts`): chosen by the
person, never derived from the health profile. The leaderboard does not show a real name, a health
id, a body metric, a route or a session.

An `audienceId` scopes a consent and a local ranking row; it does not prove that the current viewer
belongs to that group or that an invitation is valid. There is no membership or recipient directory
in this local model. The Edge Mesh adapter must verify the destination and the receiving identity;
until then, neither invite nor group metrics can be sent or shown as a working social feature.

## 3. When it stops

| Event | Effect on the projection | Effect on an already-rendered row |
|---|---|---|
| `revokeShareConsent` | `null` immediately | `visibleEntries` drops the row because its `consentId` is no longer active |
| `expiresAt` passes (1–90 days, validated on re-read) | `null` | `visibleEntries` drops the row |
| `hideEntry` | consent untouched | the row is filtered out locally; reversible with `showEntry` |
| `forgetSharing` succeeds | database deletion is confirmed | nothing left to render on this device |
| `forgetSharing` is blocked by another tab | rejects with an instruction to close other tabs and retry | deletion is **not** reported as successful |

Revocation is a record, not a delete: `revokeShareConsent` sets `revokedAt` and keeps the row so the
person can see what they allowed and when. Erasing the whole layer is separate and explicit.

## 4. Threats introduced by Wave 3 and their controls

| # | Threat | Control | Evidence |
|---|---|---|---|
| W1 | A health record travels by accident | Closed metric catalogue + `validateShareValues` + unknown-key rejection; no health import (scanned) | `sharing.test.ts` "accepts only the metrics the consent lists…", "has a closed metric catalogue…"; `sharing-boundary.test.ts` |
| W2 | The transport connects while nobody consented | `publicationAllowed()` requires the flag **and** a signaling URL; `publishableShare` is `null` otherwise | `sharing.test.ts` "is closed by default…", "publishes nothing while the transport gate is closed…" |
| W3 | An invited share becomes a public ranking | `createLeaderboardEntry` requires `audience === 'group'` | `leaderboard.test.ts` "requires a group consent…" |
| W4 | Revoking consent leaves the number visible elsewhere or mixes private groups | `visibleEntries` re-checks live consent and requires an exact `audienceId` match | `leaderboard.test.ts` revocation, expiry and "does not mix leaderboard rows across group destinations" |
| W5 | A corrupted value inflates the ranking | Per-metric bounds, applied on create **and** on re-read | `leaderboard.test.ts` "accepts only the closed metric catalogue and its bounds" |
| W6 | A fabricated "consent" is replayed | Strict record validator: id format, version, keys, period 7–90, window 1–90 days on re-read | `sharing.test.ts` "bounds the record window on re-read…" |
| W7 | The sharing layer outlives a "delete my data" action | Separate database plus confirmed `forgetSharing()` deletion; a blocked delete rejects instead of claiming success | `store/sharing.test.ts` "owns its own database and nothing else", "does not report success if another tab blocks deletion" |
| W8 | A silent outbound call appears later | Source scan for `fetch`, `WebSocket`, `RTCPeerConnection`, `@swal/edge-mesh`, mesh/xavier imports; scanner proven non-blind | `sharing-boundary.test.ts` |

## 5. Residual risks accepted for this half of Wave 3

1. **No transport, so no cross-device enforcement.** Every control above is local. A peer that
   receives a projection out of band is outside this document.
2. **Correlation across metrics.** One metric is innocuous; three together over 90 days describe a
   routine. The UI must show the union before publishing, and the adapter should publish one metric
   per consent by default.
3. **Alias stability.** The same pseudonym across challenges is a weak identifier; Wave 3 must decide
   single-use handles for public audiences (Wave 2 residual risk 1).
4. **No rate limiting or abuse channel.** `public` stays rejected until Wave 4 supplies both.
5. **Inference from timing.** A leaderboard row carries `at`; an adapter that publishes it confirms
   activity on that day. Publishing the value without the timestamp is the safer default.

## 6. Gate status

| Gate item | Status |
|---|---|
| Consent record + projection + ranking model, tested locally | **Done as a local model only** — recipient/group destination ids required; 41 sharing tests, negative controls in `docs/VERIFICATION.md` §Round 5/6 |
| Transport hard-off by default | **Done** — `publicationAllowed()` false without both flags |
| Canonical Edge Mesh adapter (`@swal/edge-mesh/web`) | **Not started** — dependency not installed; Wave 3 step 1 of the execution manifest |
| Views (`/compartir`, `/liderazgo`) | **Not started** — no UI ships before the adapter exists, so nothing can look functional |
| Independent human privacy review of this document | **Pending** — see `docs/plans/consent-privacy-payout-gates.md` §3 |
| Gate de consentimiento/privacidad/pagos | **Documented** — `docs/plans/consent-privacy-payout-gates.md` (precondición para el adaptador y para cualquier publicación con datos reales) |
| Abuse controls, moderation channel, rate limits (`public` audience) | **Pending** — Wave 4 |
| Owner device acceptance (Wave 1) and human review of the Wave 2 threat model | **Pending** |

The adapter must not be written before the human privacy review of this document is recorded, and it
must consume `publishableShare()` only: any other entry point is a defect, not a shortcut.
