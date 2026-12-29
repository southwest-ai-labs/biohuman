# Wave 2 — permissions and threat model (community layer)

Status: **implemented locally, gate review pending by a human** (2026-11-03).
Scope: the identity and group-activity layer described in `docs/plans/product-waves.md` (Wave 2).
This document is the specification the Wave 2 gate asks for; the code and tests are its proof.
No transport exists yet: Wave 3 adds the Edge Mesh adapter behind its own authorization and
abuse gate, and nothing here may be reused to publish before that gate passes.

## 1. Scope and non-goals

In scope:

- A community identity (pseudonym, discoverability, invitation policy) that is **separate** from
  the health profile and its subject id.
- Blocks and reports as local moderation records with a defined queue state.
- Group activities: creation, invitation, RSVP, change/cancel, time zone, coarse location.
- A share model where the sharer picks fields, audience and expiry, and can revoke.
- Accessible, consistent views built on `@swal/ui` primitives (see `docs/SWAL_UI_AUDIT.md`).

Out of scope for Wave 2 (each behind its own gate):

- Any network transport, sync, or leaderboard (Wave 3).
- Public activities and public profiles (Wave 3 abuse controls: rate limits, reporting channel,
  takedown).
- Forums and group perimeter operations (Wave 4: moderation process, not just UI).
- DAO, rewards, research consent and data sale (Wave 5: legal/ethics/security review).
- Any medical, injury, diagnosis, age, sex or body-composition field. None exists in the model.

## 2. Identity model

| Identity | Stored in | Id format | Purpose | Never contains |
|---|---|---|---|---|
| Health subject | `biohuman-v1` → `meta.preferences.subject` | `subj_*` | Ties workouts, metrics, backups to one person on one device | — |
| Community profile | `biohuman-community-v1` → `state/self` | `com_*` | Pseudonym for optional social features | Weight, injuries, workouts, contact details |
| Activity / invitation / RSVP | `biohuman-community-v1` | `act_*`, `inv_*`, `rsv_*` | Group coordination | Health payloads, exact addresses, coordinates |

The alias is asked to be a pseudonym, **not** a legal name. The app cannot verify pseudonymity:
`validateAlias` accepts any letter/space/dot/dash/digit string of 3–32 characters, so
"Juan Carlos Perez" is a valid alias. What is enforced is narrower — contact details,
coordinates and street addresses are rejected — and the UI asks for an alias rather than a name.
See residual risk §7.6.

There is **no key that links a community id to a health subject**. The link does not exist in
the schema, so it cannot be exported by accident. Each id namespace is validated by regex on
read (`/^com_/`, `/^act_/`, `/^inv_/`, `/^rsv_/`), which rejects a health id pasted in its place.

Why a second database: a health backup restore clears `biohuman-v1`. If community data lived in
the same database, restoring an old backup would silently delete a person's community identity,
and erasing the community layer would have to touch health stores. `src/lib/store/community.ts`
opens its own database (`biohuman-community-v1`), and the store test proves that
`forgetCommunity()` leaves stored sessions intact.

## 3. Data classification

| Class | Examples | Where it may go |
|---|---|---|
| **A — health, never social** | Sessions, sets, body metrics, Strava tokens/activities, notes, injuries, backups | Device only. Not in the community DB, not in any projection, never on a ledger. |
| **B — community identity** | Alias, discoverability flag, invitation policy, blocks, reports | Device + the audience the person explicitly chooses. Blocks/reports stay local until Wave 4 adds a channel. |
| **C — activity, shareable by allowlist** | Title, start time + zone, duration, coarse place, capacity, organizer alias, description | Only through `invitationProjection`, only for the fields the activity shares **and** the invitation lists, while the invitation is active and the activity is not cancelled. |
| **D — never** | Exact street address, coordinates, contact details (email/phone/URL), legal names, free-text notes containing them | Rejected in **every** free-text field by `clean()` (title, description, place, alias, cancellation reason, report note). Street precision is checked before the per-field limits so the place label keeps its specific message |

## 4. Permissions matrix

| Actor | Reads community profile | Reads activity | RSVP | Creates invitation | Sees exact address |
|---|---|---|---|---|---|
| Device owner (self) | Yes (local) | Yes (local) | Yes | Yes | No — never stored |
| Invited alias, active invitation | Only if `discoverable` is on | Only allowlisted fields | No (no transport yet) | No | No |
| Invited alias, expired/revoked invitation | No | No (`invitationProjection` → `null`) | No | No | No |
| Group audience | Not implemented; recorded intent only | Not implemented | No | No | No |
| Public | No | No — `audience: 'public'` is rejected at creation | No | No | No |
| Xavier (agent layer) | No — boundary test forbids any import path between the community layer and Xavier/mesh modules | No | No | No | No |
| Edge Mesh | Nothing in Wave 2; Wave 3 adapter must consume `invitationProjection` only | — | — | — | — |

Default answer to "what is shared?" is **nothing**: `discoverable: false`,
`allowInvitations: 'nobody'`, `audience: 'invited'`, no description in the default allowlist,
and `publicProjection()` returns `null` until discoverability is turned on.

## 5. Threats and controls

| # | Threat | Control | Evidence |
|---|---|---|---|
| T1 | Data leaks because sharing is on by default | Private defaults; `publicProjection` null; activity audience `invited`; explicit allowlist | `community.test.ts` "is private by default"; `group-activities.test.ts` "defaults to invitation-only" |
| T2 | Community activity re-identifies the health profile | Separate DB, separate id namespaces, no shared key, no health imports | `community-boundary.test.ts` (imports, ids); `store/community.test.ts` "erases … without touching the health database" |
| T3 | Contact details or an exact address travel inside a free-text field | `CONTACT` (email, URL, 7+ digits, digits separated only by spaces/dots/dashes, coordinates) **and** `STREET_ADDRESS` are applied by the single `clean()` every free-text field passes through — including the shareable `title` and `description` | `community.test.ts` (alias/PII cases); `group-activities.test.ts` "rejects an exact street address in a shareable field…", "rejects a phone number written with separators" |
| T4 | An invitation shares more than the activity allows | `fields ⊆ activity.sharedFields`, enforced on create and re-read | `group-activities.test.ts` "cannot widen the activity allowlist" |
| T5 | An invitation never expires or cannot be withdrawn | Mandatory `expiresAt`, bounded 1–90 days **in the record validator** (not only in the creation form), plus `revokedAt` and an `invitationStatus` gate in the projection | `group-activities.test.ts` "bounds the expiry window", "rejects a stored invitation whose expiry exceeds the 90-day bound", "rejects a stored invitation whose window is shorter than one day", "accepts the shortest allowed window, exactly one day", expiry/revoke cases |
| T6 | Capacity is bypassed or one person takes several seats | One RSVP per alias (normalized lowercase), unique `going` count, capacity check | `group-activities.test.ts` "keeps one response per alias and enforces capacity" |
| T7 | A cancelled or past activity keeps leaking | `invitationProjection` returns `null` unless `activityStatus` is `upcoming`; RSVP refused for both | `group-activities.test.ts` "stops projecting an activity that already happened", "refuses responses for cancelled or past activities" |
| T8 | Health restore deletes community identity, or community erase deletes workouts | Separate databases; erase path only opens the community DB | `store/community.test.ts` last test |
| T9 | A block is bypassed by case or spacing | Alias normalization + lowercase comparison, **and** the block list gates this device's own invitations and RSVPs (`blockedAliases`), not just visibility | `community.test.ts` "blocks once, refuses self-blocking…"; `group-activities.test.ts` "refuses to invite or answer for a blocked alias" |
| T10 | A silent outbound call appears later | The legacy `agentDomain` facade performs only local CRUD/search for every configured entity; it imports no Xavier or mesh transport. A deployment-wide flag cannot authorize data forwarding. Future social transport must consume only a typed, audience-bound projection after consent and independent review. | `agentDomain.test.ts` "keeps every configured entity local even when the legacy build flag is enabled"; `community-boundary.test.ts`; `tests/e2e/community.spec.ts` asserts `outbound === []` |
| T11 | Stored records are tampered with or gain fields | Strict validators: unknown keys rejected, ids and timestamps checked | `community.test.ts`, `group-activities.test.ts`, `store/community.test.ts` |
| T12 | Inference from coarse data (who is where, when, alone) | Location limited to city/area/venue label, no coordinates, no street address; times shown in the organizer's zone; capacity is the only count shared | `group-activities.test.ts` location cases; residual risk accepted and listed in §7 |
| T13 | Reports create a false impression that someone is handling them | The UI says the queue is local and there is no channel yet | `CommunityPanel.svelte` copy; Wave 4 gate owns the channel |
| T14 | Irreversible erase is accidental | Named consequence dialog listing exactly what is deleted and what is untouched | `CommunityPanel.svelte` + `ConfirmDialog.svelte`; e2e erase test |
| T15 | A future adapter publishes a raw activity object | The only projection function is `invitationProjection`; boundary test asserts it exists and is used | `community-boundary.test.ts` |

## 6. Abuse controls present in Wave 2

- Invitation-only activities; public audience cannot be created.
- Invitation expiry (1–90 days) and revocation, plus a status shown to the organizer.
- Blocking by alias with a reason; blocking is symmetric in intent (the alias cannot be found).
- Reporting by alias with a category; the note rejects contact details.
- Capacity bounds (2–200), duration bounds (15–480 min), title/description length bounds.
- Alias charset and length bounds; no legal names, no contact details, no coordinates.
- No free-text field is transmitted anywhere in Wave 2 because nothing is transmitted at all.

## 7. Residual risks accepted for Wave 2 (explicit)

1. **Alias stability** — a reused alias is a weak identifier across activities. Wave 3 must decide
   whether invitations use single-use handles.
2. **Inference from time + place at the coarsest setting** — a "venue" label still tells people
   where to go; that is the point of an invitation, but the organizer must choose it knowingly.
   The UI separates "city / area / venue" and explains it.
3. **Moderation is a dead end** — reports are queued locally with no recipient. This is visible in
   the UI and must not be described as "reported to someone". Wave 4 owns the channel and SLA.
4. **No rate limiting** — impossible to hit locally; Wave 3 must add it with transport.
5. **Blocks are local-only** — they gate this device's own invitations and RSVPs, but cannot stop a
   different device from contacting the person until transport exists and honours them.
6. **The alias can be a real name (unverifiable)** — pseudonymity is a request, not a control. The
   validator rejects contact details, coordinates and street addresses, but it cannot tell
   "Juan Carlos Perez" from a chosen handle. Wave 3 decides whether public audiences require a
   generated alias, and the public leaderboard must show the alias the person typed, with a
   warning, never a name derived from anything else.

## 8. Gate status

| Gate item | Status |
|---|---|
| Permission and threat specification | Written (this document) |
| Code implements the specification | Latest branch verification: 59 test files / **855** unit+integration tests green, 13 Playwright executions, `astro check` 0 errors / 0 warnings (2 hints), `tsc --noEmit` clean, Astro build successful. These checks do not replace the pending human privacy and accessibility reviews. |
| Accessible, consistent views | Labels bound to controls, `aria-describedby`/`aria-invalid` via the shared `Field`, `role="alert"` errors, `role="status"` confirmations, 44 px minimum controls from the global stylesheet, focus-visible outline, 390 px viewport with no horizontal overflow |
| Nothing shared by default | Enforced in the domain, asserted in unit tests and in the browser request listener |
| Independent review, round 1 | **Done 2026-11-03 — verdict FAIL, findings recorded and fixed.** An independent reviewer (a model that did not write this code) audited §5–§7 against the source and re-ran each claim. Findings: F1 (BLOCKER) street addresses accepted in the shareable `description`/`title` and spaced phone numbers not detected; F2 past activities still projected; F3 the 1–90 d expiry bound was not re-validated on read; F4 blocks did not gate invitations or RSVPs; F7 a legal-looking name is a valid alias. F1–F4 are fixed with regression tests that were observed failing against the previous commit; F7 is documented above as an unverifiable control (residual risk §7.6). T3, T5, T7 and T9 in §5 were corrected to describe what the code enforces |
| Independent review, round 2 (coordinator, 2026-11-03) | **Historical result, superseded by Round 6.** F3 was corrected: `MIN_INVITATION_DAYS = 1` is enforced when validating stored invitations as well as the 90-day maximum; regression tests were observed failing against `9e806ff`, then passing. The initial outbound remediation in this round was insufficient: it used a deployment-wide flag and omitted `exercise`/`routine`. Round 6 removed all Xavier/Yjs forwarding from `agentDomain`; all seven configured entities remain local even when `PUBLIC_AGENT_SYNC_ENABLED=true` (§5 T10 and `docs/VERIFICATION.md` Round 6). |
| Independent **human** security review | **Pending — recorded 2026-11-04 (task t_d13d9596).** Model and Jules reviews are complete with findings fixed (see §9); the human acceptance of the six residual risks in §7 (or new findings) is still outstanding. Owner: repository owner (iberi22). Wave 3 transport adapter must not be written until this is accepted or findings are resolved |
| Screen-reader and visual pass | **Pending** — the automated assertions pass, but the screenshot review has never been completed because the vision model is unavailable in this environment |

## 9. Wave 2 threat-model review outcome (2026-11-04, task t_d13d9596)

**Review status:** Independent model review (round 1) — FAIL with findings, all fixed with regression tests (see §8, Round 1 and Round 3/4 remediation in `docs/VERIFICATION.md`). Independent Jules read-only review of PR #42 head `547eedf` — COMPLETED; one actionable finding (P2 `forgetCommunity()` resolves on blocked IndexedDB deletion, fixed in commit `5a56070`). Independent Jules read-only review of the RIR/RPE preference delta (`ee3ae7e..323e028`) — PAUSED with `NO FINDINGS` (read-only constraint; one non-actionable usability note recorded). Local verification Round 10 (`task t_1f8e4f7c`) — PASS: 60 files / 860 unit tests, astro check 0 errors, type-check clean, astro build exit 0, 13/13 E2E, git diff --check clean; privacy/data-locality baseline PASS.

**Findings (resolved):**
- F1 (BLOCKER) — street addresses accepted in shareable `description`/`title` and spaced phone numbers missed → fixed (`clean()` now rejects street precision in every free-text field; `CONTACT` gains a digits-with-separators pattern).
- F2 (MAJOR) — past activities still projected → fixed (projection requires `activityStatus === 'upcoming'`).
- F3 (MAJOR) — 1–90 d expiry bound not re-validated on read → fixed (`MIN_INVITATION_DAYS = 1` enforced in `validateInvitation` on re-read).
- F4 (MAJOR) — blocks did not gate invitations/RSVPs → fixed (`createInvitation`/`rsvpActivity` take `blockedAliases`).
- F7 (MAJOR) — a legal-looking name is a valid alias → documented as residual risk §7.6 (unverifiable control).
- Jules P2 — `forgetCommunity()` resolved on blocked deletion → fixed (commit `5a56070` rejects with close-other-tabs message).
- Jules P2 (sharing) — `forgetSharing()` already rejected on blocked deletion; unchanged.

**Owner:** repository owner (iberi22 / Brahyan Belalcazar). **Date recorded:** 2026-11-04.

**Human acceptance of the six residual risks (§7) is still pending** — this record does not accept them. Wave 3 transport adapter must not be written until the human accepts the residual risks or opens new findings. PR #42 remains a draft and is not merged; no deployment performed.

Wave 3 must not start until the pending human review of this document is recorded. The round-1
model review raised the bar on what "the code implements the specification" means; it does not
replace the human acceptance the gate asks for.
