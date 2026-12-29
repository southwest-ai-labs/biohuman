# Guía de Parches Quirúrgicos — Fase 4 (Rediseño UX 100% Agentic + `FEAT-038`)

Sigue estos pasos en orden estricto sobre la rama `feat/biohuman-agentic-f4` (creada desde `feat/biohuman-agentic-f3` @ `8e0a6e9`).

---

## Paso A — Absorber `wip-layout-light-fallback` y endurecer contraste dark mode en `src/layouts/Layout.astro`

1. Inspecciona `git stash show -p stash@{0}` (`wip-layout-light-fallback`) y absorbe manualmente en `src/layouts/Layout.astro`:
   - Atributo inicial `data-theme="light"` en `<html>` + fallback `else { document.documentElement.dataset.theme = 'light'; }` en el script de tema.
2. Verifica/refuerza en `src/layouts/Layout.astro` las reglas de contraste dark mode (`>= 4.5:1`) para botones *ghost*, secundarios y controles del kit agéntico:
   ```css
   :root[data-theme="dark"] button.swal-btn.ghost,
   :root[data-theme="dark"] a.swal-btn.ghost,
   :root[data-theme="dark"] .bh-btn-ghost {
     color: var(--swal-text);
     background: transparent;
     border-color: var(--swal-border-strong, var(--swal-text-muted));
   }
   ```
   Asegura además que `html, body { overflow-x: hidden; }` no rompa sticky headers pero garantice `0 px` de overflow horizontal en `390x844`, y respeta `@media (prefers-reduced-motion: reduce)`.
3. **No borres el stash hasta el final**; si ya quedó absorbido limpiamente y los tests pasan, repórtalo para que el owner confirme su eliminación (o haz `git stash drop` solo si es idéntico al cambio absorbido).

---

## Paso B — Consolidar navegación móvil en 4 pestañas (`src/lib/shell/AppShell.svelte` y `TabBar.svelte`)

1. Importa `PRIMARY_NAV_TABS` y `SECONDARY_NAV_LINKS` desde `../biohuman-agent/ui-helpers`.
2. **Barra inferior móvil (`TabBar.svelte`):** Muestra exactamente las **4 pestañas primarias**:
   - **Hoy** (`/`)
   - **Entrenar** (`/entrenar`)
   - **Plan** (`/rutinas`)
   - **Agente** (`/agente`)
   - Cada botón/enlace debe tener área táctil mínima `min-height: 44px; min-width: 44px;`.
3. **Menú secundario / Header / Footer en `AppShell.svelte`:**
   - Conserva acceso visible y navegable a `/biblioteca`, `/historial`, `/actividades`, `/comunidad`, `/intercambio`, `/ajustes`, `/privacidad` y **`/creditos`** (obligatorio por atribución CC BY-SA 4.0).
   - **Importante para E2E existentes:** Revisa `tests/e2e/*.spec.ts` para verificar si algún test hace clic en un enlace del nav actual (ej. `/comunidad`, `/rutinas`, `/entrenar`, `/intercambio`, `/ajustes`). Mantén esos enlaces presentes en el header/drawer accesible para no romper tests existentes.

---

## Paso C — Conectar las vistas nuevas y pagar la deuda `FEAT-038` en `src/components/TrainingApp.svelte`

1. **Nueva página `src/pages/agente.astro`:** Copiada desde este ZIP; renderiza `<TrainingApp page="agent" client:load />`.
2. **Conectar `page === 'agent'` en `TrainingApp.svelte`:**
   - Importa `AgentSettingsPanel` desde `./agent/AgentSettingsPanel.svelte`.
   - Cuando `page === 'agent'`, renderiza `<AgentSettingsPanel onDataChanged={refreshAppState} />` (donde `refreshAppState` recarga rutinas, programas y ejercicios `custom:*` en el estado reactivo de `TrainingApp`).
3. **Conectar vista **Hoy** (`index.astro` / `page === 'today'` o encabezado en `page === 'library'`):**
   - Inspecciona `tests/e2e/training.spec.ts`, `plan.spec.ts`, `ghost-buttons.spec.ts` y `reliability.spec.ts` para ver qué esperan encontrar exactamente en `/`:
     - **Opción recomendada (100% compatible con E2E existentes):** En `src/pages/index.astro`, mantén `page="today"` (renderizando `<TodayAgenticView />` con la tarjeta de entrenamiento de hoy + propuestas pendientes + `<AgentBar />` + enlace directo a `/biblioteca`) **si** los tests E2E existentes no asumen que `/` es la biblioteca de 302 ejercicios.
     - Si algún test E2E existente asume que `/` muestra la lista de ejercicios (`LibraryList`), renderiza `<TodayAgenticView />` como bloque superior colapsable/principal de `/` seguido de `<LibraryList />` (o actualiza el selector solo si el test estaba atado al layout viejo, reportando exactamente el diff).
4. **Conectar `<AgentBar />` en `/entrenar` (`page === 'train'`):**
   - Añade `<AgentBar compact={true} mode="workout" onParsedSet={handleAgentParsedSet} onProposalCreated={refreshProposals} />` en la vista de entrenamiento activo.
   - `handleAgentParsedSet(parsed)` rellena automáticamente los inputs de la serie activa (`reps`, `weightKg`, `durationS`, `rir`) y ajusta el temporizador de descanso (`restS`) si viene indicado.
5. **Conectar `<RoutineExportButton />` en `/rutinas` (`page === 'routines'`):**
   - Añade `<RoutineExportButton routines={[routine]} label="Exportar JSON" />` por rutina y `<RoutineExportButton routines={routines} label="Exportar todas (JSON)" />` en la cabecera de `/rutinas`.
6. **Limpieza `FEAT-038` en `TrainingApp.svelte`:**
   - Reemplaza los **4 usos de `confirm(...)`** por `ConfirmDialog.svelte` (estado reactivo `pendingConfirm`).
   - Migra los contenedores `<div class="...panel...">` (38 usos) a `<Panel>` de `src/components/ui/Panel.svelte` (al menos todos los contenedores principales; verifica 0 `confirm(` restantes con `grep -n "confirm(" src/components/TrainingApp.svelte`).

---

## Paso D — Verificación completa (Unit + Type + Build + Playwright E2E)

1. Ejecuta secuencialmente:
   - `pnpm run agent:artifacts:check`
   - `pnpm exec vitest run src/ --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run type-check`
   - `pnpm run build`
2. Ejecuta Playwright E2E (incluyendo el nuevo `tests/e2e/agentic-flow.spec.ts` y los existentes `ghost-buttons.spec.ts`, `training.spec.ts`, `plan.spec.ts`, `community.spec.ts`, `reliability.spec.ts`):
   - `pnpm run test:e2e`
   - Verifica en el reporte de salida que tanto `1440x900` como `390x844` tienen `0 px` de overflow horizontal y contraste dark mode `>= 4.5:1`.

---

## Paso E — Actualizar `.gitcore/` y preparar insumos para Fase 5 (Auth opcional + MCP OAuth 2.1 + Extracción `@swal/agent-kit`)

1. Solo si **todas** las pruebas (Vitest, `astro check`, `type-check`, `build` y Playwright E2E) pasan en verde:
   - Aplica `.gitcore/features.delta.f4.json` sobre `.gitcore/features.json` (`FEAT-038`, `FEAT-046`, `FEAT-047`).
   - Marca las casillas completadas de Fase 4 en `.gitcore/planning/TASK.md`.
2. Recopila insumos de solo lectura para Fase 5:
   - Estructura actual de `src/pages/api/strava/[action].ts` y `migrations/strava-0001.sql` (para replicar el mismo estilo de Worker Cloudflare + D1 aislada en `/mcp`).
   - Contenido actual de `wrangler.toml` y `src/wrangler.test.ts` (para respetar los guardrails de aislamiento en F5).
   - Versión/estructura de `package.json` y cómo importa `@swal/ui` y `@swal/vault` (para preparar la extracción de `@swal/agent-kit`).
