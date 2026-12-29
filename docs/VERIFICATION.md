# Biohuman delivery verification — 2026-11-03

Implementation branch: `feat/biohuman-calisthenics-strava`, based on `dae5a5d`. At implementation handoff no commits, push, merge, deployment, resource creation, or real Strava authorization/publication had been performed. Production deployment was subsequently explicitly authorized and completed; see `DEPLOYMENT.md`. Existing ecosystem-generated untracked files were preserved.

## Observed local evidence

- `xavier exec "pnpm exec vitest run --maxWorkers=2"`: **48 files, 722 tests passed**, zero failures.
- `xavier exec "pnpm run type-check"`: passed.
- `xavier exec "pnpm run build"`: passed; Astro **0 errors, 0 warnings** (one informational Node test require hint). 302 exercise pages plus application routes; generated Service Worker and Worker API entrypoint.
- `xavier exec "pnpm run test:e2e"`: **10 Chromium journeys passed**, including baseline library/training/history/offline, contrast in light/dark, durable notes/effort and set correction, valid no-energy/unknown-ref import, second-tab conflict/cancel undo, full encrypted recovery, legacy assistance migration, pounds goals, transient Strava UI isolation.
- Worker runtime: locally served built `dist/server/wrangler.json` with cached Wrangler 4.127.1 and `--local`. `GET /api/strava/status` returned HTTP200 `{configured:false,connected:false}` and `POST /publish` returned HTTP503 `strava_unconfigured`, both `Cache-Control: no-store`. No external API call or credentials needed.
- Chromium Worker smoke produced zero page/console errors. Mobile history width390 had no horizontal overflow. Screenshots in ignored `test-results/`: `calisthenics-history-{desktop,mobile}.png`, `calisthenics-training-{desktop,mobile}.png`, `strava-unconfigured-mobile.png`.
- `xavier exec "git diff --check"`: no whitespace errors.

## Review and regressions

Independent storage/progress and Strava reviews found real defects, subsequently fixed and regression-tested: strict backup mode/repetition validation; preserved legacy assistance and rich draft data on correction; pound goal display; old OAuth/refresh failures must not erase a replacement grant; refresh lease snapshot CAS; local wall time for Strava publication; short non-final activity pagination. Correcting unsupported drops/clusters/sides is explicitly rejected without modifying the record. Native backup data is not forced through the lossy portable SWAL contract for rendering.

A first full suite run alongside browser workers timed out CPU-heavy KDF/CLI tests; bounded unit concurrency passed the whole suite. Run unit and browser suites sequentially on busy machines. Do not weaken encryption KDF settings to accelerate tests.

## Boundaries and pending acceptance

- Strava HTTP responses in unit tests are mocked, with **real in-memory SQLite** for its SQL constraints/transactions. Browser Strava isolation uses an intercepted provider response; it proves UI separation, not real-account OAuth.
- Dedicated D1 binding, seven documented settings/secrets and revocation subscription are not configured. GitHub repository secret names show only deployment account/token configuration. Follow `docs/STRAVA.md`; do not put secrets in source, logs or chat.
- No physical iPhone/Safari, native installation, real Cloudflare D1 or real Strava account grant/refresh/publication acceptance has run. The new release now serves https://biohuman.swal.network; see `DEPLOYMENT.md`.
- The publication timezone is explicit in its preview and must match the Strava athlete profile. Ambiguous creation results stay pending and never automatically create again. Reconnecting removes the remote metadata receipt; inspect Strava before republishing an old session.
- Backups encrypt exports, not local IndexedDB at rest. Custom exercises/assessments have bounded safe-JSON validation because no native editing schema exists. The catalogue has handstand push-ups but no free-standing handstand hold record; technical coaching content is not certified.
- Cloud backup, agentic coaching, supersets and 1RM/plate UI remain independent optional modules. They are not counted as fully delivered features.

## GitCore interpretation

`.gitcore/features.json` now contains canonical comma-string `implemented_in` entries, current test references and explicit external launch gaps. Its mean is an inventory score, not proof of professional production readiness. The scanner remains a heuristic: it penalizes `implemented` versus its expected `stable` status and missing test lists for historical deployment/CI entries. No status was changed merely to inflate that score.

Final whole-branch review also found stale undo/editor state surviving external refresh; refresh now clears transient identity-bound state, with a browser regression proving cancellation cannot resurrect a prior identity. The last build/typecheck and all 10 E2E journeys passed after this fix. Scanner successfully parses all 33 features: claimed inventory mean84.7%, heuristic76.8%; external release gaps remain explicit.

## Wave 1 addendum — 2026-11-03 (optional onboarding, weekly plan, off-catalogue skills)

Branch `feat/biohuman-calisthenics-strava`, head `295078f`.

- `pnpm run check`: **0 errors, 0 warnings** (one informational `require` hint in `src/lib/strava/server.test.ts`).
- `pnpm run type-check`: passed.
- `pnpm exec vitest run --maxWorkers=2`: **51 files, 747 tests passed**, zero failures (25 new: 12 plan, 6 skill measures, 6 privacy-boundary, plus the extended backup round-trip).
- A source-level privacy guard (`src/lib/domain/privacy-boundary.test.ts`) reads the three new modules with Vite `?raw` imports and fails if they gain a network call, `localStorage`, or an import of Xavier, Edge Mesh, Strava, Surreal or yjs-fleet. It includes its own positive control so the scan cannot silently match nothing.
- `pnpm exec astro build`: passed; server and client bundles built.
- `pnpm exec playwright test`: **11 Chromium journeys passed**, including the new `tests/e2e/plan.spec.ts` (optional onboarding → weekly plan → per-day edit survives reload → start planned day → cancel → handstand mark persists → next-session card on `/` → 390 px without horizontal overflow, zero page errors).
- New records verified against the encrypted backup: `training-profile`, the `programs` store and `skill-measures` survive create → delete database → restore. They are excluded from the health interchange file, Xavier, Strava and leaderboards; no medical fields are collected.
- `ci.yml` on PR #42 head `295078f` reports **failure before any step runs**: GitHub check-run annotation says *"The job was not started because an Actions budget is preventing further use."* This is a billing/budget block, not a code failure; the equivalent gates were executed locally above. PR #42 stays a draft and unmerged.

Still pending for the Wave 1 gate: owner sustained-use acceptance, manual Safari/iPhone and Android review, and resolving whatever friction those sessions reveal. No deployment, merge or external activation was performed in this addendum.

Visual evidence captured from the built output at head `0eaeb36`: `test-results/wave1/{plan,skills}-{desktop,mobile}.png` (1280×900 and 390×844). Both runs reported zero page/console errors and no horizontal overflow, and the E2E suite asserts labels, roles and persistence. **The vision review of those four screenshots could not be completed**: every `vision_analyze` call returned `Model is unavailable` (upstream 400). Treat the visual pass as pending, not passed.

## Wave 2 addendum — 2026-11-03 (community identity, group activities, shared UI layer)

Branch `feat/biohuman-calisthenics-strava`, work committed on top of `158571b`.

- `pnpm run check`: **0 errors, 0 warnings** (two informational hints in pre-existing tests).
- `pnpm run type-check`: passed.
- `pnpm exec vitest run --maxWorkers=2`: **55 files, 801 tests passed**, zero failures (54 new across the two domain suites, the store suite and the Wave 2 boundary guard).
- `pnpm exec playwright test`: **13 Chromium journeys passed** (11 before), including the two new community journeys.
- `pnpm run build` (`astro check && astro build`): passed; `/comunidad/index.html` emitted.
- New modules: `src/lib/domain/community.ts`, `src/lib/domain/group-activities.ts`, `src/lib/store/community.ts` (its own IndexedDB database `biohuman-community-v1`), `src/components/CommunityPanel.svelte`, `src/pages/comunidad.astro`, and the shared layer `src/components/ui/{Panel,Status,EmptyState,Field,ConfirmDialog}.svelte`.
- New tests: `community.test.ts` (19), `group-activities.test.ts` (25), `store/community.test.ts` (6), `community-boundary.test.ts` (10), `tests/e2e/community.spec.ts` (2 journeys).
- Wave 2 boundary guard reads the real sources with Vite `?raw` imports: the community layer may not call `fetch`/`WebSocket`/`sendBeacon`, may not import Xavier, Edge Mesh, Strava, Surreal or yjs-fleet, and may not import the health store/domain at all. The browser journey additionally records every request and asserts the list of non-local requests is empty.
- Independence proof: `forgetCommunity()` deletes only `biohuman-community-v1`; the store test reads a stored session afterwards and finds it intact. A full health backup still filters meta by `HEALTH_META`, so community records never enter the encrypted health backup.
- Privacy defaults verified in code and tests: `discoverable: false`, `allowInvitations: 'nobody'`, `audience: 'invited'` (a `public` audience is rejected with a Wave 3 message), `publicProjection()` returns `null`, and `invitationProjection()` returns `null` for revoked, expired or cancelled rows. Exact addresses and coordinates are rejected in the location field; contact details are rejected in alias, title, description, cancellation reason and report note.
- Accessibility in the new screen: bound labels, `aria-describedby`/`aria-invalid`, `role="alert"`/`role="status"`, `<fieldset>`/`<legend>` for checkbox groups, 390 × 844 viewport with no horizontal overflow, zero page errors.
- Docs: `docs/plans/wave2-threat-model.md` (permissions matrix, threat table, residual risks, gate status) and `docs/SWAL_UI_AUDIT.md` (measured `@swal/ui` adoption, remaining custom controls, incremental migration plan).

Still pending for the Wave 2 gate: an independent human review of the threat model (the reviewer must accept the residual risks in §7 or open findings), a screen-reader pass, and the visual review. **Correction (2026-11-03, round 3):** an earlier revision of this line claimed screenshots at `test-results/wave2/community-{desktop,mobile,dark}.png`; those files never existed — `tests/e2e/community.spec.ts` took no screenshots and `test-results/wave2/` was never created. The same applies to the `test-results/wave1/` paths cited in the Wave 1 addendum. The paths now exist for real: `test-results/community-desktop-light.png`, `test-results/community-mobile-light.png`, `test-results/community-mobile-dark.png`, produced by the spec itself at the current head. **`vision_analyze` still returns `Model is unavailable`**, so the visual pass is recorded as pending, not passed — the screenshots are evidence for a human, not a completed review.

`ci.yml` on PR #42 remains **blocked before any step** by the GitHub Actions account budget (`runner_id=0`, empty steps, annotation *"The job was not started because an Actions budget is preventing further use"*). The equivalent gates ran locally above; no paid Actions usage was enabled. PR #42 stays a draft and unmerged.

### What Wave 3 must not do without its own gate

Transport is absent by design. The Edge Mesh adapter, public audience, leaderboards, forums and the
moderation channel are not implemented; `docs/plans/wave2-threat-model.md` §7 lists the residual
risks (alias stability, coarse-place inference, local-only moderation, no rate limiting, local-only
blocks) that the next wave must resolve rather than inherit silently.


## Production follow-up

The existing Worker was updated using the Hermes credential after fresh preflight. Version `f3751cc5-4425-436e-9476-38aaf50df1ac` serves 100% traffic at https://biohuman.swal.network. Eleven HTTP routes passed and a real Chromium smoke verified the new UI with zero console errors and no mobile overflow. No Strava credentials, D1 binding, account authorization, resource provisioning, Git push or merge was performed. See `DEPLOYMENT.md` for evidence and rollback.

## Round 3 — Wave 2 independent review findings, remediation (2026-11-03)

An independent reviewer that did not write the Wave 2 code audited `docs/plans/wave2-threat-model.md`
§5–§7 against the source and re-ran every claim it could. Verdict: **FAIL** — five findings, one of them
a blocker on the exact class-D guarantee the document asserted.

| ID | Sev | Defect | Fix in this round |
|---|---|---|---|
| F1 | BLOCKER | `STREET_ADDRESS` was applied only to `location.label`. The shareable `description` and `title` passed `clean()`, which checked `CONTACT` only, so `Calle 93 #11-27` travelled inside a projection; `/\b\d{7,}\b/` also missed `+57 300 123 4567` | `clean()` now rejects street precision for every free-text field, and `CONTACT` gains a digits-with-separators pattern. The place label keeps its specific message by checking before `clean()` |
| F2 | MAJOR | `invitationProjection` returned `null` only for `cancelled`; a past activity kept projecting | Projection requires `activityStatus === 'upcoming'` |
| F3 | MAJOR | The 1–90 day expiry bound lived only in `createInvitation`; `validateInvitation` accepted a decade-long `expiresAt` on re-read | The bound is now a property of the stored record — first the maximum, then the 1-day minimum in round 4 (below) |
| F4 | MAJOR | Blocks never gated invitations or RSVPs | `createInvitation` and `rsvpActivity` take `blockedAliases`; `CommunityPanel` passes the local block list |
| F7 | MAJOR | A legal-looking full name is a valid alias | Not fixable by validation; documented as residual risk §7.6 and removed from the §2 "never contains" claim instead of being asserted |

Threat-model §2, §3, §5 (T3, T5, T7, T9) and §7–§8 were rewritten to describe what the code enforces.

### Evidence at the remediation head

- `pnpm exec vitest run --maxWorkers=2`: **55 files, 806 tests passed** (was 801).
- Negative control: the five new regression tests were run against the previous `group-activities.ts`
  (`git checkout --` then restore) and **all five failed**, then passed with the fix. A test that cannot
  fail is not evidence.
- `pnpm run check`: 0 errors, 0 warnings, 2 hints. `pnpm run type-check`: clean.
- `pnpm exec astro build`: exit 0 (12.8 s).
- `pnpm exec playwright test tests/e2e/community.spec.ts`: 2 passed, zero page errors, zero outbound
  requests, 390 × 844 with no horizontal overflow. The spec now writes
  `test-results/community-desktop-light.png`, `community-mobile-light.png` and `community-mobile-dark.png`.

### Still not claimed

- The independent **human** security review of §5–§7 (six residual risks) — pending.
- Screen-reader and visual review — the vision model is unavailable, so the screenshots are for a human.
- GitHub Actions — still blocked before any step by the account budget; no paid usage enabled.

## Round 4 — F3 and the first outbound gate (2026-11-03, later corrected)

Round 3 closed the *upper* bound of the invitation window and its own summary said the 1–90 day bound
was "a property of the stored record". A re-read of the fix showed that only half of it was: the
validator rejected `lifetimeMs <= 0` and `> 90 days`, so a stored invitation expiring six hours after
creation — or already expired but still `active` by any lenient consumer — survived the re-read.

- `MIN_INVITATION_DAYS = 1` is now enforced in `validateInvitation` (`lifetimeMs < 86_400_000` throws),
  and `createInvitation` reuses the same constant instead of a literal `1`.
- Two regression tests were added **before** the fix and observed failing against `9e806ff`
  (`rejects a stored invitation whose window is shorter than one day`, `accepts the shortest allowed
  window, exactly one day`); the first failed with `expected [Function] to throw an error`.
- Round 2 initially found the only outbound path unsafe: `agentDomain` forwarded every domain record
  (health included) to Xavier and the legacy Yjs bus, including on delete. The first attempted fix used
  a build flag and denied only five entities. A later audit found `exercise` and `routine` were not
  denied, and a deployment-wide flag is not individual consent. **That first gate was insufficient
  and has been removed in Round 6 below.**

### Evidence (head with this round's changes, before commit)

- `pnpm exec vitest run --maxWorkers=2`: **55 files, 812 tests passed** (was 806; +2 group-activities,
  +4 agentDomain).
- Negative control 1: the two new expiry tests failed against the pre-fix source.
- Negative control 2: the historical `agentDomain` forwarding tests failed against the pre-fix source.
  They were later replaced by tests asserting that all configured entities remain local even when
  `PUBLIC_AGENT_SYNC_ENABLED=true`.
- `pnpm run check`: 0 errors, 0 warnings, 2 hints. `pnpm run type-check`: exit 0.
- `pnpm exec astro build`: exit 0; `dist/client/comunidad/index.html` emitted.

### Still not claimed

- The independent **human** security review of the threat model and its six residual risks — pending.
- Real Wave 3 transport: none exists. The consent gate is a precondition, not a feature.
- Anything published, merged, deployed or paid for in this round: nothing.

## Round 5 — Wave 3 local half: consent, projection, ranking, transport gate (2026-11-03)

Wave 3 opens with the half that cannot leak anything: the model that decides *what* may be shared
and the gate that decides *whether* anything can leave. No adapter, no view, no traffic.

- `src/lib/domain/sharing.ts`: closed metric catalogue (`handstand-best-seconds` 0.1–3600 s,
  `sessions-this-week` 0–50, `plan-adherence-pct` 0–100), consent record with audience
  `self`/`invited`/`group`, `public` rejected at validation, described period 7–90 days, window
  1–90 days re-validated on read (the same defect class as F3, prevented here from the start),
  revocation as a record, and `shareProjection()` that returns `null` for the local audience, a
  revoked or expired consent, or a value outside the consent's allowlist.
- `src/lib/domain/leaderboard.ts`: a ranking row requires a **group** consent (an `invited` consent
  is a message to one person), carries one allowlisted metric and the pseudonym from the Wave 2
  community layer, can be hidden locally, and `visibleEntries()` re-checks every row against live
  consents — which is what makes revocation and expiry propagate to a surface already rendered.
- `src/lib/store/sharing.ts`: third database `biohuman-sharing-v1`, strict validators on read,
  `revokeConsentById`, `hideEntryById`, and `forgetSharing()` that deletes only this layer.
- `src/lib/domain/sharing-boundary.test.ts`: reads the three sources through Vite `?raw` and proves
  the scanner is not blind before asserting there is no `fetch`/`WebSocket`/`RTCPeerConnection`, no
  `@swal/edge-mesh` import, no mesh/xavier import and no health-store import, that exactly one module
  reads the flags, and that the flag reader has no truthy fallback.

### Evidence (local, this round)

- `pnpm exec vitest run --maxWorkers=2`: **59 files, 850 tests passed** (was 55/812; +4 files,
  +38 tests: sharing 14, leaderboard 10, store 6, boundary 8).
- Negative controls: the boundary scanner is asserted against four hand-written violations before it
  is trusted; the flag tests assert `YES`/`on`/`0`/`false`/`''` all read as off; the
  `publishableShare` tests assert `null` with no flag, `null` with the flag but no URL, and non-null
  only with both.
- No transport exists to test: `@swal/edge-mesh` is not installed, no view imports these modules,
  and `pnpm-lock.yaml` is unchanged. `publishableShare` therefore has **no non-test consumer** — that
  is the intended state until the adapter exists, and the adapter is its only permitted consumer.
  Unlike the Wave 2 helper this replaced, the absence of a consumer is what keeps the surface closed
  rather than an unfinished integration being mistaken for a working feature.

### Still not claimed

- The Edge Mesh adapter, the `/compartir` and `/liderazgo` views, and any real publication.
- The human privacy review of `docs/plans/wave3-threat-model.md` (pending; it is the precondition for
  writing the adapter).
- The `public` audience, which needs the Wave 4 abuse controls and moderation channel.

## Round 6 — privacy correction and Wave 1 reliability findings (2026-11-03)

- `agentDomain` is now local-only for all seven configured entities. CRUD and search no longer import
  or call Xavier or the legacy Yjs bus; setting `PUBLIC_AGENT_SYNC_ENABLED=true` does not change that.
  The sharing path remains a separate typed projection, and no consumer or adapter publishes it.
- `liftWorkout()` validates legacy session structure before reading it. A corrupt record causes the
  IndexedDB migration transaction to abort, leaving v1 data in place; direct unit cases cover null
  payloads, invalid timestamps, malformed exercise blocks and malformed set logs.
- `cfAiInfer()` resolves the route against the browser origin or an explicit base URL. In a Node
  environment without either, it returns the local fallback instead of passing a relative URL to
  fetch.
- `ensureCloneable()` checks the `DataCloneError` name structurally, including runtimes where the
  thrown object is not an `Error` instance.
- Shared consent now requires an opaque target id for invitation and group audiences. Ranking rows
  carry that id and are filtered against the selected group. This does not authenticate membership;
  the adapter remains gated until the recipient/group directory is designed and reviewed.
- `forgetSharing()` rejects if another tab blocks IndexedDB deletion; it no longer treats a blocked
  request as a successful erase.

### Evidence (local, branch worktree)

- `xavier exec "./node_modules/.bin/vitest run --maxWorkers=2"`: 59 files, **855 tests passed**.
- `xavier exec "./node_modules/.bin/astro check && ./node_modules/.bin/tsc --noEmit"`: 0 errors,
  0 warnings, 2 informational hints; TypeScript completed with exit 0.
- `xavier exec "./node_modules/.bin/astro build"`: exit 0.
- `xavier exec "./node_modules/.bin/playwright test"`: **13 E2E journeys passed**, including the
  current training/routines selectors and the community no-network journey.
- No Cloudflare transport, public audience, deployment, merge or payout was enabled. GitHub Actions
  remains unavailable before its first step due the account budget; local gates are the evidence here.

## Round 7 — community database deletion and Jules review (2026-11-04)

- Jules' read-only review of PR #42 confirmed a P2 in `forgetCommunity()`: IndexedDB `onblocked`
  resolved the promise even though another tab prevented deletion, so the UI could report success
  while community data remained. The coordinator reproduced the behavior and corrected it to reject
  with a close-other-tabs/retry message. A `finally` block clears the in-flight deletion promise so
  the user can retry after closing the other tab.
- A regression case opens a second database connection, asserts that erasure rejects while blocked,
  closes the connection, retries, then confirms the community state is empty. `forgetSharing()` already
  rejected on a blocked deletion and its behavior is unchanged.

### Evidence (local, branch worktree)

- `xavier exec "./node_modules/.bin/vitest run --maxWorkers=2"`: 59 files, **855 tests passed**.
- `xavier exec "./node_modules/.bin/vitest run src/lib/store/community.test.ts src/lib/store/sharing.test.ts --maxWorkers=2"`:
  2 files, **14 tests passed**.
- `git diff --check`: passed. The PR remains draft and open; this round does not merge or deploy.

## Round 8 — effort-band color fidelity and responsive visual pass (2026-11-04)

- Manual rendering review of the active training runner at 1365 × 900 and 390 × 844 found no
  horizontal overflow. At 390 px all visible controls measured at least 44 px, and the active
  number field showed the shared visible focus outline.
- That review caught that `--swal-accent-orange` resolves to the neutral brand text color in
  BioHuman's Bone Warm theme. RIR 2 therefore rendered with a neutral border despite being labeled
  as a colored effort band. The band now derives intermediate hues with `color-mix()` from shared
  `@swal/ui` danger, warning and success tokens; chip text remains the accessible theme text color.
- The domain tests assert the band palette source, and the training E2E checks the rendered band
  border differs from its text color as well as preserving RIR 2 ↔ RPE 8 and persisted correction.

### Evidence (local, branch worktree)

- `xavier exec "pnpm test"`: 59 files, **856 tests passed**; the effort-domain target contributed
  41 passing cases.
- `xavier exec "pnpm run test:e2e"`: **13/13 browser journeys passed**, including the RIR/RPE color
  assertion and persisted correction flow.
- Astro check: 0 errors, 0 warnings, 2 informational hints; TypeScript and production build passed.
- Visual inspection used the built client with system Chromium at 1365 px and 390 px; measured
  `scrollWidth === viewportWidth` at both sizes and visible focus styling on mobile.
- Full screen-reader review, owner device acceptance, Wave 2 privacy review and live sharing gates
  remain pending; this local screenshot pass does not clear those gates.

## Round 9 — local effort history, coverage and preference (2026-11-04)

- Added `EffortProgress` to local training history. It displays a selectable 7/30/90-day or all-time
  window, rated-set coverage, an average only after five ratings, and a labeled RIR distribution.
  RPE values convert to RIR before combining the history, so mixed logging scales are comparable.
- `effortStateFromSessions()` projects only session date, set completion/phase and RIR/RPE from the
  local `TrainingSession`; notes, subject identity, routine/exercise names and Strava records are
  not included in the analytical state. No network adapter or publication path was added.
- Browser journey now logs five rated sets, completes and reloads the workout, and confirms RIR 2.0,
  five-of-five coverage and the corresponding histogram bucket in the history view.
- Added a persisted preferred effort scale in profile settings. Existing profiles safely default to
  RIR; settings and encrypted backup validation accept only RIR/RPE. Browser coverage saves RPE as
  the preference, records five RPE 8 sets and confirms the RPE average and equivalent RIR bucket.

### Evidence (local, branch worktree)

- `xavier exec "pnpm test"`: 60 files, **860 tests passed**.
- `xavier exec "pnpm run test:e2e"`: **13/13 browser journeys passed**.
- `xavier exec "./node_modules/.bin/astro check && ./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/astro build"`:
  exit 0; Astro 0 errors / 0 warnings (2 hints), TypeScript and production build passed.
- Owner acceptance and physical device/screen-reader review remain open.

## Round 10 — local verification of integrated surfaces (2026-11-04, task t_1f8e4f7c)

Scope: Wave 1 (personal calisthenics) and Wave 2 (@swal/ui + community foundations) surfaces,
plus the Wave 3 local model, Strava isolation and the privacy/data-locality baseline. All gates
run locally through `xavier exec`. No GitHub Actions usage was enabled; the account budget block
remains in place and was not circumvented.

### Commands and results

- `xavier exec "pnpm test"`: **60 files, 860 tests passed**, zero failures.
- `xavier exec "pnpm run check"`: **0 errors, 0 warnings, 2 hints** (141 files).
- `xavier exec "pnpm run type-check"`: exit 0 (clean).
- `xavier exec "pnpm exec astro build"`: exit 0; client + server bundles built; `/index.html` emitted.
- `xavier exec "pnpm run test:e2e"`: **13/13 Chromium journeys passed** (training, reliability,
  plan, community, ghost-buttons), zero page errors.
- `xavier exec "git diff --check"`: no whitespace errors.

Focused privacy/data-locality checks (all passed):

- `src/lib/agentDomain.test.ts`: all seven configured entities (`exercise`, `routine`,
  `workout-session`, `body-metric`, `preferences`, `active-session`, `dietary-profile`) stay local
  even with `PUBLIC_AGENT_SYNC_ENABLED=true`; `xavierAdd`, `xavierSearch` and `meshPublish` are
  never called.
- `src/lib/domain/privacy-boundary.test.ts`: Wave 1 records (`training-plan`, `skill-measures`,
  `store/plan`) contain no `fetch`, `WebSocket`, `localStorage`, Xavier, Edge Mesh, Strava,
  Surreal or yjs-fleet import.
- `src/lib/domain/community-boundary.test.ts`: community layer makes no outbound call, imports no
  health module, owns its own DB (`biohuman-community-v1`), and ships nothing by default.
- `src/lib/domain/sharing-boundary.test.ts`: sharing layer makes no outbound call, imports no
  health module, reads transport flags in exactly one place, and `publicationAllowed()` is false
  unless both `PUBLIC_EDGE_MESH_ENABLED` and `PUBLIC_EDGE_MESH_SIGNALING_URL` are set.
- E2E `community.spec.ts`: zero non-local outbound requests during the full community flow.
- E2E `reliability.spec.ts` ("mass goals respect pounds and Strava activity data stays outside
  the local database"): Strava activities fetched via the intercepted provider never appear in
  `biohuman-v1` IndexedDB.

### Data-locality findings (PASS)

1. **Default workout, body, Strava and note data stay on the device.**
   - Health data lives in `biohuman-v1` (IndexedDB) via `openBio()`; `createBackup`/`restoreBackup`
     only touch `biohuman-v1` and filter meta by `HEALTH_META`, so community and sharing records
     never enter the encrypted health backup.
   - Strava tokens/activities are server-side only, in memory, 24 h max, and are explicitly
     excluded from backups, statistics and AI (see `docs/STRAVA.md` and `privacidad.astro`).
   - Notes are stored as session fields inside `biohuman-v1` and are excluded from the health
     interchange (`toHealthFile`/`toContract` paths) and from `effortStateFromSessions()`, which
     projects only date, completion/phase and RIR/RPE.
2. **No health payload is sent to Xavier.**
   - `src/lib/xavier.ts` is the only Xavier client. It is imported by `aui.ts` and `llm.ts` for
     optional agentic UI/RAG, neither of which is invoked by any default surface in this build, and
     by `xavierSync.ts`, whose `startXavierSync()` is never called anywhere in the app (no caller
     in `src/pages` or `src/components`). `agentDomain` (the CRUD facade every domain record goes
     through) never calls Xavier or the legacy Yjs bus, even with `PUBLIC_AGENT_SYNC_ENABLED=true`.
3. **No health payload is sent to Edge Mesh.**
   - `src/lib/mesh.ts` (legacy Yjs bus) is not imported by any surface in `src/pages` or
     `src/components`; it is reachable only through the uninvoked `saveAuiSpec()` helper.
   - The Wave 3 sharing layer (`src/lib/domain/sharing.ts`, `src/lib/store/sharing.ts`) has no
     transport: `@swal/edge-mesh` is not installed, there is no adapter, and `publicationAllowed()`
     returns false unless both `PUBLIC_EDGE_MESH_ENABLED` and `PUBLIC_EDGE_MESH_SIGNALING_URL` are
     set (neither is set in this environment).
4. **No health payload is sent to public channels or chain.**
   - No `@swal/econ-sdk` consumption, no `EconEvent` emission, no ledger call anywhere in `src/`.
   - `orionDeepLink` produces a local `orionhealth://` deep link or a `https:` fragment URL from
     an explicit user action (Export/Publish) only; nothing is published automatically.
   - The `public` audience is rejected at validation in `sharing.ts`; `createLeaderboardEntry`
     requires `audience === 'group'`.
5. **Outbound request inventory (default surfaces).**
   - Strava panel → same-origin `/api/strava/*` only, and only when the user opens/connects
     Strava (optional, unconfigured by default → "Integración opcional sin configurar").
   - Exercise artwork → same-origin `/exercises/...svg`.
   - LLM billing → same-origin `/api/ai/infer` only if invoked by agentic UI.
   - No call to Xavier (`:8006`), Edge Mesh signaling, public channels or chain occurs in the
     default flow.

### Findings (non-blocking)

- F-V10-1: `src/lib/xavier.ts` defaults `XAVIER_URL` to `http://localhost:8006` when
  `PUBLIC_XAVIER_URL` is unset. This is only reachable through optional agentic UI/RAG, which is
  not wired into any default surface; keep it that way and do not set `PUBLIC_XAVIER_URL` in
  production without a consent gate.
- F-V10-2: `src/lib/surreal.ts` and `src/lib/cloudflareVaultAdapter.ts` are stubs/adapters that
  are never activated (`setStorageAdapter` is never called in the app). They must not be enabled
  without a review; the health store stays on IndexedDB.
- F-V10-3: `saveAuiSpec()` (in `src/lib/aui.ts`) calls `xavierAdd` and `meshPublish`; it has no
  caller in `src/`. Do not wire it into default surfaces.
- F-V10-4: GitHub Actions remain blocked before the first step by the account budget. No paid or
  non-budgeted Actions were enabled; local `xavier exec` gates remain the evidence. PR #42 stays
  draft and unmerged.
- F-V10-5: Owner device acceptance (Safari/iPhone, Android), screen-reader pass and the
  independent Wave 2/Wave 3 human privacy reviews remain pending external gates and are not
  cleared by this local run.

### Verdict

Wave 1 and Wave 2 local surfaces: **PASS** (automated + boundary guards + 13 E2E journeys).
Data-locality baseline: **PASS** (no health payload published to Xavier, Edge Mesh, public
channels or chain in the default flow). Remote publication performed: **none**.
