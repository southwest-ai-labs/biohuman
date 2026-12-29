# Guía de Parches Quirúrgicos — Fase 2 (sobre archivos existentes)

Sigue estos 5 pasos quirúrgicos **sin romper ninguno de los 860 tests actuales de `src/`**.

---

## Paso A — Cherry-pick de `3725d37` (`origin/develop`, fix de motores)

1. Crea la rama `feat/biohuman-agentic-f2` desde `docs/agentic-redesign-f1` (`bd9d718`), después de crear el tag `checkpoint/pre-agentic-f2`.
2. Ejecuta `git cherry-pick --no-commit 3725d37` para inspeccionar si entra limpio:
   - Si aplica sin conflictos y los tests de `src/lib/model/engine.test.ts` y `src/lib/timers/engine.test.ts` pasan, haz commit: `fix(engines): cherry-pick lossless model round trip and integer timer plans (#34)`.
   - Si hubiera conflicto no trivial, ejecuta `git cherry-pick --abort` y repórtalo en el bloque de salida (no bloquea F2).

---

## Paso B — Retiro limpio de `FEAT-022` (cero monetización en BioHuman)

1. **Inspecciona ANTES de borrar:**
   - Revisa `src/pages/creditos.astro` y el caso `page === 'credits'` en `TrainingApp.svelte`:
     - Si muestra **atribución de licencias** (CC BY-SA 4.0 / Workout-Guide / open source), **NO LO BORRES** (es obligatorio por licencia).
     - Solo elimínalo si fuera una pantalla de recarga de créditos de facturación.
   - Revisa `src/wrangler.test.ts:8`:
     - Si es una aserción de seguridad que verifica que `wrangler.toml` NO contiene `'swal-billing'`, **CONSÉRVALA** intacta.
2. **Elimina los archivos residuales de billing:**
   - `src/lib/billing.ts`
   - `src/lib/billing.test.ts`
   - `src/lib/llmBilling.test.ts`
   - `src/lib/worker-ai.example.ts`
   - `docs/PLAN_AUI_BILLING_20PCT.md`
3. **Limpia referencias en `src/lib/domain.config.ts` y `src/lib/llm.ts`:**
   - En `src/lib/domain.config.ts`: elimina el bloque `billing: { ... }`.
   - En `src/lib/llm.ts`: elimina imports de `./billing` (`canAffordInference`, `creditStatus`, `cfAiInfer`) y ramas `billing-blocked` / `domainConfig.billing`. Si `llm.ts` tiene una ruta remota que dependía de `cfAiInfer`, devuélvela explícitamente como deshabilitada (`{ ok: false, reason: 'remote-disabled' }` o equivalente compatible con sus callers actuales) y verifica con `grep -rn "billing" src/` que no queden imports rotos.

---

## Paso C — Fix `FEAT-041`: soporte de `custom:<slug>` en `src/lib/session.ts` y arranque

1. Abre `src/lib/session.ts` y busca dónde resuelve ejercicios por referencia (`exerciseByRef` u otro lookup limitado a los 302 `wg:*`).
2. Reemplaza esa resolución por `exByRef` y `modeOf` importados desde `./model/catalogue`:
   - `validateRoutine(r: RoutineV2)` debe aceptar cualquier `ref` que `exByRef(item.ref)` resuelva (tanto `wg:*` como `custom:*` registrados previamente con `registerCustom()`).
   - `startWorkout(routine: RoutineV2, bodyKg: number)` debe usar `exByRef(item.ref)` y `modeOf(item.ref)` para inicializar los bloques y series de ejercicios `custom:*` sin lanzar error.
3. Revisa `src/lib/store/validate.ts`:
   - Añade a `HEALTH_META` las claves necesarias para persistencia del núcleo agéntico y ejercicios personalizados (si aún no existe un object store `customExercises` en `biohuman-v1` v2):
     - `'custom-exercises'`
     - `'agent-proposals'`
     - `'agent-audit'`
     - `'agent-undo'`
   - Asegúrate de que `validateMeta` acepte dichas claves con `safeTree`.
4. En `src/lib/store/app.ts` (`loadApp`):
   - Al hidratar la app, lee la lista de ejercicios personalizados (`getMeta('custom-exercises')` o el store existente si `db.ts` ya tiene `customExercises`) y llama a `registerCustom(customList)` para que `exByRef()` los conozca desde el primer instante.

---

## Paso D — Conectar el adaptador real de BioHuman (`src/lib/biohuman-agent/store-adapter.ts`)

1. El archivo `src/lib/biohuman-agent/store-adapter.ts` incluido en el ZIP provee una plantilla tipada que envuelve `src/lib/store/repo.ts`, `src/lib/store/plan.ts` y `src/lib/model/catalogue.ts`.
2. Ajusta únicamente los nombres de campos exactos si alguna firma de `putRoutine` / `listRoutines` / `saveProgram` / `listPrograms` / `listSessions` / `getMeta` / `setMeta` difiere en parámetros posicionales vs. objeto en tu `repo.ts` y `plan.ts` actuales.
3. No modifiques `src/lib/agent-kit/*` para importar nada de `src/lib/store/*` ni `src/lib/model/*` (el test `src/lib/agent-kit/boundary.test.ts` fallará a propósito si se viola esa frontera).

---

## Paso E — Hook de generación de artefactos en `package.json`

1. Añade en `package.json` -> `"scripts"`:
   - `"agent:artifacts": "node scripts/generate-agent-artifacts.mjs"`
   - `"agent:artifacts:check": "node scripts/generate-agent-artifacts.mjs --check"`
2. Ejecuta `pnpm run agent:artifacts` para generar:
   - `public/exercises-index.json`
   - `public/agent-rules.md`
   - `public/llms.txt`
   - `public/schemas/agent-plan-v1.schema.json`
3. Opcionalmente encadena `pnpm run agent:artifacts &&` antes de `astro check && astro build` en `"build"`, o valida en el reporte que `agent:artifacts:check` pasa en verde.
