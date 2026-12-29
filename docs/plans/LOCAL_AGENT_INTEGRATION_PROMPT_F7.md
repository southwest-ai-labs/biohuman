# Prompt para Agente Integrador Local — BioHuman Fase 7 (Cámara + MediaPipe Pose 3D + Keyframes + Blur Facial Local)

Copia y pega este prompt en tu agente local desde la raíz de `iberi22/biohuman`.

---

```markdown
Eres el agente integrador local de `iberi22/biohuman`. Vas a ejecutar **exclusivamente la Fase 7 (`FEAT-054`: Laboratorio de Cámara `/postura`, MediaPipe Pose 3D con `GpuLeaseManager`, máquina de 4 keyframes automáticos, guía postural por voz y blur facial local en `<canvas>`)** usando `biohuman-fase7-camera-mediapipe-keyframes.zip`.

## CONTRATO DE 4 LÍNEAS
- **OWNS:** Rama nueva `feat/biohuman-agentic-f7` desde `feat/biohuman-agentic-f6` (`48509d8`), integración de `src/lib/agent-kit/vision/*`, actualización de `src/lib/agent-kit/{index.ts,boundary.test.ts}`, `scripts/extract-swal-agent-kit.mjs`, `src/pages/postura.astro`, `src/components/agent/CameraPostureLab.svelte`, `tests/e2e/posture-lab.spec.ts`, conexión de `page === 'posture'` en `TrainingApp.svelte`, enlace `/postura` en `SECONDARY_NAV_LINKS` (manteniendo `PRIMARY_NAV_TABS` en 4 tabs y `/creditos` accesible), `'**/*.task'` en `globIgnores` de `astro.config.mjs`, sincronización de `packages/swal-agent-kit/` y actualización de `.gitcore/features.json` (`FEAT-054`) + `TASK.md`.
- **MUST NOT TOUCH:** `main`, `wrangler.toml` raíz, `src/wrangler.test.ts`, `migrations/strava-0001.sql`, `e2e-ta/`, `/creditos`, ni hacer `git push` o `wrangler deploy`.
- **DONE MEANS:** `pnpm run agent:artifacts:check`, `pnpm run agent-kit:extract && pnpm run agent-kit:check`, `pnpm exec vitest run src/ --maxWorkers=2` (incl. `vision.test.ts` y `boundary.test.ts`), `pnpm run check` (0 errores), `pnpm run type-check` (0 errores, sin `@types/node`), `pnpm run build` (PASS, verificando que `sw.js` no precachee `webllm`, `.wasm` ni `.task` y que exista `dist/client/postura/index.html`) y `pnpm run test:e2e` (incl. `posture-lab.spec.ts` en móvil `390x844` y desktop `1440x900`).
- **HANDS BACK TO:** Owner + Arquitecto (para generar el ZIP final de **Fase 8** — Pipeline Vision LLM → `ProposalDiffCard`, Exportar Collage Técnico PNG 1-clic y Diario Postural Cifrado).

## PASOS OBLIGATORIOS

1. **Preflight:**
   - Verifica estar en `feat/biohuman-agentic-f6` (`48509d8`) con working tree limpio (ignorando untracked conocidos).
   - Crea tag `checkpoint/pre-agentic-f7` y rama `feat/biohuman-agentic-f7`.

2. **Descomprimir y validar `MANIFEST.json`:**
   - Descomprime `biohuman-fase7-camera-mediapipe-keyframes.zip` en `/tmp/biohuman-f7` y valida todos los SHA-256 contra `MANIFEST.json`.

3. **Ejecutar `INTEGRATION_PATCHES_F7.md` en orden estricto (Pasos A -> D):**
   - **Paso A:** Añadir `'**/*.task'` a `workbox.globIgnores` en `astro.config.mjs`. Opcionalmente instalar `@mediapipe/tasks-vision` con `pnpm add @mediapipe/tasks-vision` y excluirlo en `vite.optimizeDeps.exclude` (si hay problema de red/compatibilidad, omitirlo y reportarlo: el loader es lazy/estructural y todo pasa igual).
   - **Paso B:** Copiar `src/lib/agent-kit/vision/*`, `src/lib/agent-kit/{index.ts,boundary.test.ts}` y `scripts/extract-swal-agent-kit.mjs`. Ejecutar `pnpm run agent-kit:extract && pnpm run agent-kit:check`.
   - **Paso C:** Copiar `src/pages/postura.astro`, `src/components/agent/CameraPostureLab.svelte` y `tests/e2e/posture-lab.spec.ts`. Conectar `page === 'posture'` en `TrainingApp.svelte`, añadir `/postura` a `SECONDARY_NAV_LINKS` (conservando 4 `PRIMARY_NAV_TABS` y `/creditos`) y añadir enlace visible a `/postura` en `TodayAgenticView.svelte` o `AgentSettingsPanel.svelte`.
   - **Paso D:** Correr toda la batería de verificación (evidencia cruda):
     - `pnpm run agent:artifacts:check`
     - `pnpm run agent-kit:check`
     - `pnpm exec vitest run src/ --maxWorkers=2`
     - `pnpm run check`
     - `pnpm run type-check`
     - `pnpm run build`
     - `pnpm run test:e2e`
   - **Solo si TODO pasa en verde:** aplicar `.gitcore/features.delta.f7.json` en `.gitcore/features.json` y actualizar `.gitcore/planning/TASK.md`.

4. **Commit local (NO push) y reporte final exacto:**
   - Commit: `feat(vision): integrate F7 MediaPipe Pose 3D, 4-keyframe machine, local face blur and /postura lab`.
   - Devuélveme este bloque exacto para generar el **ZIP de Fase 8 (Vision LLM -> ProposalDiffCard + Collage PNG + Diario Postural Cifrado)**:

   === REPORTE DE INTEGRACIÓN F7 -> LISTO PARA ZIP F8 ===
   - Rama F7 y commit: feat/biohuman-agentic-f7 @ <sha>
   - @mediapipe/tasks-vision instalado: YES (<version>) / NO (<motivo>)
   - Paquete portable sincronizado: packages/swal-agent-kit/ (@swal/agent-kit@0.2.0, archivos=<N>, agent-kit:check PASS/FAIL)
   - Validaciones (evidencia cruda):
     - agent:artifacts:check: PASS/FAIL
     - vitest src/: <archivos/tests PASS> (incl. vision.test.ts, boundary.test.ts, wrangler.test.ts)
     - astro check: <errores/warnings>
     - type-check: PASS/FAIL
     - build: PASS/FAIL (dist/client/postura/index.html existe: YES/NO; sw.js excluye webllm/wasm/task: YES/NO)
     - playwright test:e2e: <specs/tests PASS> (incl. posture-lab.spec.ts en 390x844 y 1440x900)
   - Estado .gitcore/features.json: total=56, FEAT-054 implemented/passes=true, FEAT-055..056 planned
   - Insumos clave para F8 (Diario postural en backup cifrado + Vision LLM):
     - Estructura de respaldo cifrado actual (dónde se arman/validan claves en src/lib/store/validate.ts o backup) para incluir 'posture-diary' limpiamente.
   - Bloqueadores o notas para F8: <lista o Ninguno>
   === FIN REPORTE F7 ===
```
