# Prompt para Agente Integrador Local — BioHuman Fase 4 (Rediseño UX Móvil + `/agente` + `FEAT-038`)

Copia y pega este prompt en tu agente local desde la raíz de `iberi22/biohuman`.

---

```markdown
Eres el agente integrador local de `iberi22/biohuman`. Vas a ejecutar **exclusivamente la Fase 4 (Rediseño UX 100% Agentic móvil-first, `/agente`, `<AgentBar/>`, `<ProposalDiffCard/>`, exportar JSON en `/rutinas`, limpieza `FEAT-038` y E2E Playwright)** usando `biohuman-fase4-agentic-ui-redesign.zip`.

## CONTRATO DE 4 LÍNEAS
- **OWNS:** Rama nueva `feat/biohuman-agentic-f4` desde `feat/biohuman-agentic-f3` (`8e0a6e9`), integración de `src/components/agent/*`, `src/pages/agente.astro`, `src/lib/biohuman-agent/{ui-helpers.ts,ui-helpers.test.ts,index.ts}`, `tests/e2e/agentic-flow.spec.ts`, parches quirúrgicos en `Layout.astro`, `AppShell.svelte`, `TabBar.svelte`, `TrainingApp.svelte`, absorción del fallback `data-theme="light"` de `wip-layout-light-fallback` y actualización de `.gitcore/features.json` (`FEAT-038`, `FEAT-046`, `FEAT-047`) + `TASK.md` solo tras todas las pruebas en verde.
- **MUST NOT TOUCH:** `main`, `wrangler.toml`, `migrations/`, `e2e-ta/`, `src/lib/agent-kit/*` (frontera portable intacta), ni hacer `git push` o `wrangler deploy`. Mantén intactos los archivos untracked y **preserva `/creditos` accesible** por atribución obligatoria CC BY-SA 4.0.
- **DONE MEANS:** `pnpm run agent:artifacts:check`, `pnpm exec vitest run src/ --maxWorkers=2`, `pnpm run check` (0 errores), `pnpm run type-check` (0 errores, sin `@types/node`), `pnpm run build` (PASS) y `pnpm run test:e2e` (incluyendo `agentic-flow.spec.ts` y `ghost-buttons.spec.ts` en verde, 0 `confirm(` en `TrainingApp.svelte`, 0 overflow horizontal en `390x844`).
- **HANDS BACK TO:** Owner + Arquitecto (para validación real en teléfono y luego ZIP de Fase 5 — Registro Opcional + MCP OAuth 2.1 + Extracción `@swal/agent-kit`).

## PASOS OBLIGATORIOS

1. **Preflight:**
   - Verifica estar en `feat/biohuman-agentic-f3` (`8e0a6e9`) con working tree limpio (ignorando untracked conocidos).
   - Crea tag `checkpoint/pre-agentic-f4` y rama `feat/biohuman-agentic-f4`.

2. **Descomprimir y validar `MANIFEST.json`:**
   - Descomprime `biohuman-fase4-agentic-ui-redesign.zip` en `/tmp/biohuman-f4` y verifica todos los SHA-256 contra `MANIFEST.json`.

3. **Ejecutar `INTEGRATION_PATCHES_F4.md` en orden estricto (Pasos A -> E):**
   - **Paso A:** Absorbe `data-theme="light"` de `stash@{0}` (`wip-layout-light-fallback`) en `src/layouts/Layout.astro` + refuerza el contraste dark mode para botones ghost/secundarios (`>= 4.5:1`).
   - **Paso B:** Copia `src/lib/biohuman-agent/{ui-helpers.ts,ui-helpers.test.ts,index.ts}`, `src/components/agent/*`, `src/pages/agente.astro` y `tests/e2e/agentic-flow.spec.ts`. Consolida las 4 pestañas móviles (`Hoy`, `Entrenar`, `Plan`, `Agente`) en `TabBar.svelte` / `AppShell.svelte` manteniendo accesibles `/biblioteca`, `/historial`, `/intercambio`, `/comunidad`, `/ajustes` y `/creditos`.
   - **Paso C:** Conecta en `TrainingApp.svelte`:
     - `page === 'agent'` -> `<AgentSettingsPanel />`
     - `index.astro` (`/`) -> `<TodayAgenticView />` (verificando compatibilidad con `tests/e2e/*.spec.ts` existentes)
     - `page === 'train'` -> `<AgentBar compact={true} mode="workout" ... />` conectado a los inputs de serie activa y descanso
     - `page === 'routines'` -> `<RoutineExportButton />` por rutina y global
     - Reemplaza los **4 `confirm(...)`** por `ConfirmDialog.svelte` y migra los `.panel` principales a `Panel.svelte` (`FEAT-038`).
   - **Paso D:** Corre la batería completa (evidencia cruda):
     - `pnpm run agent:artifacts:check`
     - `pnpm exec vitest run src/ --maxWorkers=2`
     - `pnpm run check`
     - `pnpm run type-check`
     - `pnpm run build`
     - `pnpm run test:e2e`
   - **Paso E (Solo si todo pasó en verde):**
     - Aplica `.gitcore/features.delta.f4.json` en `.gitcore/features.json` y marca las casillas de F4 en `.gitcore/planning/TASK.md`.
     - Recopila insumos de solo lectura para Fase 5: estructura de `src/pages/api/strava/[action].ts`, `migrations/strava-0001.sql`, `wrangler.toml`, `src/wrangler.test.ts` y cómo `package.json` consume `@swal/ui` y `@swal/vault`.

4. **Commit local (NO push) y reporte final exacto:**
   - Commit: `feat(ui): integrate F4 100% agentic mobile-first redesign, /agente center, AgentBar and FEAT-038 cleanup`.
   - Devuélveme este bloque exacto:

   === REPORTE DE INTEGRACIÓN F4 -> LISTO PARA ZIP F5 ===
   - Rama F4 y commit: feat/biohuman-agentic-f4 @ <sha>
   - Stash wip-layout-light-fallback: ABSORBED (<nota si se conservó o se limpió>)
   - FEAT-038 métricas finales: confirm() en TrainingApp = <N> | .panel restantes = <N> | /creditos accesible = YES/NO
   - Validaciones (evidencia cruda):
     - agent:artifacts:check: PASS/FAIL
     - vitest src/: <archivos/tests PASS>
     - astro check: <errores/warnings>
     - type-check: PASS/FAIL
     - build: PASS/FAIL
     - playwright test:e2e: <specs/tests PASS> (incl. agentic-flow.spec.ts y ghost-buttons.spec.ts)
   - Insumos exactos para F5 (Auth opcional + MCP OAuth 2.1 + Extracción @swal/agent-kit):
     - src/pages/api/strava/[action].ts (patrón Worker/D1/env bindings): <resumen>
     - migrations/strava-0001.sql (convención SQLite/D1): <resumen>
     - wrangler.toml y src/wrangler.test.ts (reglas de bindings): <resumen>
     - package.json (cómo consume @swal/ui y @swal/vault): <resumen>
   - Bloqueadores o notas para F5: <lista o Ninguno>
   === FIN REPORTE F4 ===
```
