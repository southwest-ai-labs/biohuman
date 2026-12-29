# Guía de Parches Quirúrgicos — Fase 8 (Vision Coach + Collage Técnico PNG + Diario Postural Cifrado)

Sigue estos pasos en orden estricto sobre la rama `feat/biohuman-agentic-f8` (creada desde `feat/biohuman-agentic-f7`).

---

## Paso A — Verificar precondición de Fase 7 y aislamiento raíz

1. Confirma que `feat/biohuman-agentic-f7` ya tiene integrados `src/lib/agent-kit/vision/*`, `src/pages/postura.astro` y `tests/e2e/posture-lab.spec.ts`.
2. **NO modifiques `wrangler.toml` raíz ni `src/wrangler.test.ts`** (0 bindings en la app principal).

---

## Paso B — Integrar módulos portables F8 en `src/lib/agent-kit/`

1. Copia los archivos nuevos y actualizados de `src/lib/agent-kit/`:
   - `vision/vision-coach.ts`
   - `vision/collage-exporter.ts`
   - `vision/posture-diary.ts`
   - `vision/vision-coach.test.ts`
   - `vision/index.ts` (exporta los 3 módulos nuevos)
   - `auth/e2ee-boundary.ts` (bloquea `posture-diary`, `postureDiary`, `blurredDataUrl`, `fullOverlayDataUrl` en sync MCP cloud)
   - `boundary.test.ts` (actualiza el umbral mínimo a `>= 34` archivos no-test portables)
2. Verifica que `src/lib/agent-kit/boundary.test.ts` y `src/lib/agent-kit/vision/vision-coach.test.ts` pasen al 100%.

---

## Paso C — Integrar dominio BioHuman (`posture-coach.ts`, `posture-diary-store.ts`) y respaldo cifrado

1. Copia:
   - `src/lib/biohuman-agent/posture-coach.ts`
   - `src/lib/biohuman-agent/posture-diary-store.ts`
   - `src/lib/biohuman-agent/posture-coach.test.ts`
2. En `src/lib/biohuman-agent/index.ts`:
   - Añade `export * from './posture-coach';` y `export * from './posture-diary-store';`.
3. **Integración con respaldo cifrado `@swal/vault` (`src/lib/store/validate.ts`):**
   - Añade `'posture-diary'` a `HEALTH_META` en `src/lib/store/validate.ts`.
   - Verifica `validateMeta()` y `validateBackup()` en `src/lib/store/validate.ts` (y el exportador de respaldo en `src/lib/store/`): al ser una clave de `HEALTH_META` almacenada en `biohuman-v1`, el respaldo cifrado `@swal/vault` la incluirá y validará con `safeTree()` automáticamente. Si el exportador/importador de backup lista claves de meta explícitamente en lugar de iterar `HEALTH_META`, añade `'posture-diary'` ahí también.

---

## Paso D — Actualizar UI de `/postura` y añadir E2E `posture-coach-diary.spec.ts`

1. Copia:
   - `src/components/agent/PostureDiaryPanel.svelte`
   - `src/components/agent/CameraPostureLab.svelte` (versión F8: conserva el 100% de los `data-testid` y flujos de F7, y añade los botones **Analizar con Coach IA**, **Exportar collage PNG**, **Copiar prompt técnico**, **Guardar en Diario Postural**, `<ProposalDiffCard />` inline y `<PostureDiaryPanel />`).
   - `tests/e2e/posture-coach-diary.spec.ts`
2. Revisa en `src/components/TrainingApp.svelte` que cuando `page === 'posture'` se pase `onDataChanged={refreshAppState}` (opcional, para que si apruebas una rutina desde `/postura` el estado global se refresque al instante).

---

## Paso E — Re-sincronizar `@swal/agent-kit`, verificar todo y cerrar F8

1. Ejecuta secuencialmente (evidencia cruda):
   - `pnpm run agent-kit:extract && pnpm run agent-kit:check`
   - `pnpm run agent:artifacts:check`
   - `pnpm exec vitest run src/ --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run type-check`
   - `pnpm run build`
   - `pnpm run test:e2e` (incluyendo `posture-lab.spec.ts` y `posture-coach-diary.spec.ts`)
2. **Solo si TODO pasa en verde:**
   - Aplica `.gitcore/features.delta.f8.json` sobre `.gitcore/features.json` (`FEAT-055` y `FEAT-056` -> `implemented`, `passes: true`, `progress_pct: 100`).
   - Marca Fase 8 completada en `.gitcore/planning/TASK.md`.
