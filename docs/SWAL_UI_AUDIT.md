# @swal/ui adoption audit — BioHuman (Wave 2)

Measured on 2026-11-03 from the working tree, not from memory. Reproduce with:

```bash
python3 - <<'PY'
import re, pathlib
for f in sorted(pathlib.Path('src').rglob('*.svelte')):
    s = f.read_text()
    head = s.split('</script>')[0]
    prims = sorted(set(re.findall(r'\b(Button|Card|Badge|Input|Table|Tabs|Skeleton|Modal|StatusBadge|Toaster|AppShell|MobileNav)\b', head)))
    print(f, prims,
          'button', len(re.findall(r'<button\b', s)),
          'input', len(re.findall(r'<input\b', s)),
          'select', len(re.findall(r'<select\b', s)),
          'textarea', len(re.findall(r'<textarea\b', s)),
          'panel', len(re.findall(r'class="[^"]*\bpanel\b', s)))
PY
```

## 1. What the app really uses from `@swal/ui` today

| File | Primitives imported | Notes |
|---|---|---|
| `src/layouts/Layout.astro` | `Toaster`, `@swal/ui/tokens?inline` | Every one of the 12 `.astro` pages renders through this layout, so tokens and the toast host are app-wide. |
| `src/components/AuiRenderer.svelte` | `Button`, `Card`, `Badge`, `Input`, `Table`, `Tabs`, `Skeleton`, `Modal`, `StatusBadge` | The agentic-UI renderer is the heaviest consumer; it only renders a whitelisted prop set. |
| `src/components/TrainingApp.svelte` | `Button`, `Badge` | 190 lines of markup; the bulk of the app's surfaces and forms. |
| `src/components/HistoryList.svelte` | `Badge`, `Button` | |
| `src/components/LibraryList.svelte` | `Button` | |
| `src/components/CommunityPanel.svelte` (new) | `Badge`, `Button` + the local `ui/` layer | Wave 2 screen. |
| `src/components/ui/Panel.svelte` (new) | `Card` | Shared panel surface. |
| `src/components/ui/ConfirmDialog.svelte` (new) | `Modal`, `Button` | Irreversible-action dialog. |
| `src/lib/shell/TabBar.svelte` | `AppShell` (as a token/contract reference only) | Local shell still renders the chrome. |
| `src/lib/shell/AppShell.svelte` | `MobileNav` reference | Carries a `TODO` to swap to the Fize extraction; not swapped in Wave 2 (see §4). |

## 2. What is still custom (the real gap)

| Surface | Count in `.svelte` sources |
|---|---|
| Raw `<button>` | 22 |
| Raw `<input>` | 50 |
| Raw `<select>` | 25 |
| Raw `<textarea>` | 5 |
| `class="… panel"` occurrences | 46 |

Interpretation:

- The **card/panel** surface is the largest duplication: 46 hand-written `.panel` elements with
  the same border, radius and padding defined once in `Layout.astro`. `ui/Panel.svelte` now wraps
  `@swal/ui` `Card` and is used by the new screen.
- **Form controls** are native on purpose in most screens: `Input` from `@swal/ui` covers text
  only, and the app needs `number`, `datetime-local`, `select` and `textarea` with the app's
  shared `label`/error styling. `ui/Field.svelte` gives those a single a11y contract instead of
  forcing the primitive.
- **Buttons** are already mostly `@swal/ui` in components; the 22 raw `<button>` elements live in
  inline rows and icon actions that need custom layout, and in `MobileNav`/`TabBar`.

## 3. The shared layer added in Wave 2

| Component | Backed by | Contract |
|---|---|---|
| `ui/Panel.svelte` | `@swal/ui` `Card` | eyebrow / title / actions / children; one heading order (`h2`). |
| `ui/Status.svelte` | plain element + tokens | `role="alert"` for errors, `role="status"` otherwise; one place to change announce behaviour. |
| `ui/EmptyState.svelte` | plain element + tokens | Heading + honest sentence + optional single action. No fake data. |
| `ui/Field.svelte` | native control via snippet | `label[for]`, hint and error wired with `aria-describedby` and `aria-invalid`. |
| `ui/ConfirmDialog.svelte` | `@swal/ui` `Modal` + `Button` | Names the consequence, one destructive action, explicit cancel. |

These are not a new design system: they are the minimum vocabulary the audit showed was being
re-invented on every screen. New screens must use them; existing screens migrate incrementally.

## 4. Deliberate decisions (and why)

1. **Shell not swapped to `@swal/ui` `AppShell` in Wave 2.** The local shell is coupled to the
   app's nav model (`IconName` union, mobile drawer behaviour, `aria-current`), and the Wave 1
   e2e journeys depend on it. A swap is a visual/navigation refactor that needs its own visual
   review, not a side effect of the community wave. Tracked as a separate increment with the
   existing `TODO` in `AppShell.svelte`.
2. **`window.confirm` not replaced globally yet.** Three call sites in `TrainingApp.svelte`
   (delete routine, delete session, cancel session) are covered by e2e tests that accept the
   native dialog. Replacing them is a behaviour change on the training flow — the part the owner
   is currently accepting — so `ConfirmDialog` is introduced on the new screen first and the
   swap is scheduled after the Wave 1 owner review.
3. **`Input` primitive used only where a text input is enough.** `ui/Field.svelte` standardises
   `select`/`textarea`/`number` without pretending the primitive covers them.
4. **Tokens are the source of truth.** No new colour, radius or spacing literals were added; the
   new components only use `--swal-*` custom properties.

## 5. Migration plan (incremental, each with acceptance criteria)

| Increment | Scope | Acceptance |
|---|---|---|
| I1 (done) | `ui/` layer + community screen | unit tests, e2e, 390 px no overflow, zero page errors |
| I2 | Replace the 46 `.panel` occurrences in `TrainingApp.svelte` with `ui/Panel` | full e2e suite green; screenshot diff reviewed; no DOM/role change that breaks existing selectors |
| I3 | Replace native `confirm()` on the three training call sites with `ui/ConfirmDialog` | update the two e2e specs that accept a native dialog; suite green |
| I4 | Swap `src/lib/shell/AppShell.svelte` for `@swal/ui` `AppShell`/`MobileNav` | desktop + mobile screenshot review, keyboard nav check, `aria-current` preserved |
| I5 | Adopt `@swal/ui` `Input` for text fields that do not need `number`/`date` semantics | a11y check on error wiring |

I2–I5 are not started. They touch the flow the owner is still accepting, so they wait for the
Wave 1 owner review rather than landing under a green but unobserved test suite.

## 6. Accessibility status of the new screen

- Every control has a bound label (`ui/Field` or an explicit `<label for>`).
- Errors and hints are linked with `aria-describedby`; invalid controls carry `aria-invalid`.
- Errors announce with `role="alert"`; confirmations with `role="status"`.
- Checkbox groups sit in `<fieldset>`/`<legend>`; title and time are visibly disabled because they
  cannot be unshared.
- Minimum control height (44 px), focus-visible outline and reduced-motion behaviour come from
  the global stylesheet in `Layout.astro`; nothing new overrides them.
- 390 × 844 viewport: no horizontal overflow (asserted in e2e).
- The training runner received a local visual pass at 1365 × 900 and 390 × 844; both viewports fit,
  controls remain at least 44 px high, and keyboard focus stays visible. Manual screen-reader review
  and screenshot review of the community screen and app shell are still **pending**; see
  `docs/VERIFICATION.md`.
