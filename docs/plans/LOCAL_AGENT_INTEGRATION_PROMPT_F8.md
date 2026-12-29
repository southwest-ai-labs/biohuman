# Prompt para Agente Integrador Local — BioHuman Fase 8 (Cierre Ola F6–F8: Vision Coach → `ProposalDiffCard` + Collage PNG + Diario Postural Cifrado)

Copia y pega este prompt en tu agente local desde la raíz de `iberi22/biohuman` (una vez completada la integración de Fase 7).

---

```markdown
Eres el agente integrador local de `iberi22/biohuman`. Vas a ejecutar **la Fase 8 (`FEAT-055` y `FEAT-056` — cierre completo de la ola F6–F8): Pipeline Vision LLM con 3 niveles de privacidad → `ProposalDiffCard`, Exportar Collage Técnico PNG en 1 clic y Diario Postural Local Cifrado** usando `biohuman-fase8-vision-coach-posture-diary.zip`.

## CONTRATO DE 4 LÍNEAS
- **OWNS:** Rama nueva `feat/biohuman-agentic-f8` desde `feat/biohuman-agentic-f7`, integración de `src/lib/agent-kit/vision/{vision-coach.ts,collage-exporter.ts,posture-diary.ts,vision-coach.test.ts,index.ts}`, actualización de `src/lib/agent-kit/{auth/e2ee-boundary.ts,boundary.test.ts}`, `src/lib/biohuman-agent/{posture-coach.ts,posture-diary-store.ts,posture-coach.test.ts,index.ts}`, `'posture-diary'` en `HEALTH_META` de `src/lib/store/validate.ts`, `src/components/agent/{PostureDiaryPanel.svelte,CameraPostureLab.svelte}`, `tests/e2e/posture-coach-diary.spec.ts`, re-extracción de `packages/swal-agent-kit/` y actualización de `.gitcore/features.json` (`FEAT-055`, `FEAT-056`) + `TASK.md`.
- **MUST NOT TOUCH:** `main`, `wrangler.toml` raíz, `src/wrangler.test.ts`, `migrations/strava-0001.sql`, `e2e-ta/`, `/creditos`, ni hacer `git push` o `wrangler deploy`.
- **DONE MEANS:** `pnpm run agent-kit:extract && pnpm run agent-kit:check`, `pnpm run agent:artifacts:check`, `pnpm exec vitest run src/ --maxWorkers=2` (incl. `vision-coach.test.ts`, `posture-coach.test.ts`, `boundary.test.ts` y `wrangler.test.ts`), `pnpm run check` (0 errores), `pnpm run type-check` (0 errores, sin `@types/node`), `pnpm run build` (PASS) y `pnpm run test:e2e` (incl. `posture-lab.spec.ts` y `posture-coach-diary.spec.ts` en verde).
- **HANDS BACK TO:** Owner + Arquitecto (cierre de `v0.3.0-agentic-multimodal` listo para pruebas en teléfono real y deploy manual a `biohuman.swal.network`).

## PASOS OBLIGATORIOS

1. **Preflight:**
   - Verifica estar en `feat/biohuman-agentic-f7` con working tree limpio (ignorando untracked conocidos).
   - Crea tag `checkpoint/pre-agentic-f8` y rama `feat/biohuman-agentic-f8`.

2. **Descomprimir y validar `MANIFEST.json`:**
   - Descomprime `biohuman-fase8-vision-coach-posture-diary.zip` en `/tmp/biohuman-f8` y valida todos los SHA-256 contra `MANIFEST.json`.

3. **Ejecutar `INTEGRATION_PATCHES_F8.md` en orden estricto (Pasos A -> E):**
   - **Paso A:** Confirmar `wrangler.toml` raíz y `src/wrangler.test.ts` intactos.
   - **Paso B:** Copiar `src/lib/agent-kit/vision/*`, `src/lib/agent-kit/auth/e2ee-boundary.ts` y `src/lib/agent-kit/boundary.test.ts`.
   - **Paso C:** Copiar `src/lib/biohuman-agent/{posture-coach.ts,posture-diary-store.ts,posture-coach.test.ts}`; añadir sus exports en `src/lib/biohuman-agent/index.ts`; añadir `'posture-diary'` a `HEALTH_META` en `src/lib/store/validate.ts` (y verificar que el backup cifrado `@swal/vault` lo incluya limpiamente).
   - **Paso D:** Copiar `src/components/agent/{PostureDiaryPanel.svelte,CameraPostureLab.svelte}` y `tests/e2e/posture-coach-diary.spec.ts`. En `TrainingApp.svelte` pasa `onDataChanged` a `<CameraPostureLab />` si corresponde.
   - **Paso E:** Ejecutar toda la batería de verificación (evidencia cruda):
     - `pnpm run agent-kit:extract && pnpm run agent-kit:check`
     - `pnpm run agent:artifacts:check`
     - `pnpm exec vitest run src/ --maxWorkers=2`
     - `pnpm run check`
     - `pnpm run type-check`
     - `pnpm run build`
     - `pnpm run test:e2e`
   - **Solo si TODO pasa en verde:** aplicar `.gitcore/features.delta.f8.json` en `.gitcore/features.json` (`FEAT-055` y `FEAT-056` al 100%) y marcar Fase 8 completada en `.gitcore/planning/TASK.md`.

4. **Commit local + tag de estabilidad sugerido (NO push) y reporte final:**
   - Commit: `feat(vision-coach): integrate F8 Vision LLM coach to ProposalDiffCard, 1-click PNG collage and encrypted posture diary`.
   - Devuélveme este bloque exacto:

   === REPORTE DE CIERRE F8 — BIOHUMAN v0.3.0 MULTIMODAL READY ===
   - Rama F8 y commit: feat/biohuman-agentic-f8 @ <sha>
   - wrangler.toml raíz y src/wrangler.test.ts: INTACTOS (0 bindings, PASS)
   - Paquete portable sincronizado: packages/swal-agent-kit/ (@swal/agent-kit@0.2.0, archivos=<N>, agent-kit:check PASS)
   - Validaciones (evidencia cruda):
     - agent:artifacts:check: PASS/FAIL
     - vitest src/: <archivos/tests PASS> (incl. vision-coach, posture-coach, boundary, wrangler)
     - astro check: <errores/warnings>
     - type-check: PASS/FAIL
     - build: PASS/FAIL
     - playwright test:e2e: <specs/tests PASS> (incl. posture-lab y posture-coach-diary)
   - Estado .gitcore/features.json: total=56, FEAT-041..FEAT-056 todos implemented/passes=true/100%
   - Respaldo cifrado @swal/vault incluye 'posture-diary' y MCP cloud lo excluye: YES/NO
   === FIN REPORTE F8 ===
```
