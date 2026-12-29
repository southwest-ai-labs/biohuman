# Prompt para Agente Integrador Local — BioHuman Fase 3 (Motor IA Local WebGPU estilo Shelf)

Copia y pega este prompt en tu agente local desde la raíz de `iberi22/biohuman`.

---

```markdown
Eres el agente integrador local de `iberi22/biohuman`. Vas a ejecutar **exclusivamente la Fase 3 (Motor de IA Local en GPU `CapabilityRouter` + WebLLM Worker + Tier 1 determinista)** usando `biohuman-fase3-webgpu-runtime.zip`.

## CONTRATO DE 4 LÍNEAS
- **OWNS:** Rama nueva `feat/biohuman-agentic-f3` desde `feat/biohuman-agentic-f2` (`2dbaebe`), integración de `src/lib/agent-kit/runtime/*`, actualización de `src/lib/agent-kit/{index.ts,boundary.test.ts}`, integración de `src/lib/biohuman-agent/{deterministic-intent.ts,runtime.ts,index.ts,runtime.test.ts}`, ajuste de `vite.worker` y `globIgnores` en `astro.config.mjs`, y actualización de `.gitcore/features.json` (`FEAT-045`) + `.gitcore/planning/TASK.md` solo tras pruebas en verde.
- **MUST NOT TOUCH:** `main`, `wrangler.toml`, `migrations/`, `e2e-ta/`, `src/pages/*` (UI y `/agente` son Fase 4), `src/lib/localAi/*`, `src/lib/llm.ts`, ni hacer `git push` o `wrangler deploy`. Mantén intactos los archivos untracked y el stash `wip-layout-light-fallback`.
- **DONE MEANS:** `pnpm run agent:artifacts:check`, `pnpm exec vitest run src/ --maxWorkers=2` (100% PASS incluyendo `boundary.test.ts`, `capability-router.test.ts` y `runtime.test.ts`), `pnpm run check` (0 errores), `pnpm run type-check` (0 errores sin añadir `@types/node`) y `pnpm run build` (PASS, verificando que el bundle inicial NO precachee pesos LLM).
- **HANDS BACK TO:** Owner + Arquitecto (para recibir el ZIP de Fase 4 — Rediseño UX Móvil 4 vistas + `/agente` + `@swal/ui` Bone).

## PASOS OBLIGATORIOS

1. **Preflight:**
   - Verifica estar en `feat/biohuman-agentic-f2` (`2dbaebe`) con working tree limpio (ignorando untracked conocidos).
   - Crea tag `checkpoint/pre-agentic-f3` y rama `feat/biohuman-agentic-f3`.

2. **Descomprimir y validar `MANIFEST.json`:**
   - Descomprime `biohuman-fase3-webgpu-runtime.zip` en `/tmp/biohuman-f3` y verifica todos los SHA-256 contra `MANIFEST.json`.

3. **Ejecutar `INTEGRATION_PATCHES_F3.md` en orden estricto (Pasos A -> E):**
   - **Paso A:** Actualizar `astro.config.mjs` añadiendo `vite.worker = { format: 'es' }` y ampliando `globIgnores` de Workbox para excluir `**/webllm*` y `**/*.wasm`.
   - **Paso B (WebLLM):** Instala `@mlc-ai/web-llm` con `pnpm add @mlc-ai/web-llm` y añádelo a `vite.optimizeDeps.exclude` (si hubiera bloqueo de red o incompatibilidad de build, omítelo y repórtalo: el worker compila y pasa tests con 0 errores igual gracias a la carga lazy estructural).
   - **Paso C:** Copia todos los archivos `src/lib/agent-kit/*` y `src/lib/biohuman-agent/*` según `MANIFEST.json`. No toques `src/lib/localAi/*` ni `src/lib/llm.ts`.
   - **Paso D:** Corre todas las validaciones en secuencia y, solo si todo está en verde, aplica `.gitcore/features.delta.f3.json` sobre `.gitcore/features.json` y actualiza `.gitcore/planning/TASK.md`.
   - **Paso E (Solo lectura — Insumos exactos para Fase 4 UI):** Recopila:
     - Lista de archivos en `src/pages/` y `src/components/` (especialmente `src/components/ui/`).
     - Estructura de `src/layouts/Layout.astro` + el diff de `git stash show -p stash@{0}` (`wip-layout-light-fallback`).
     - Props y estructura de navegación de `src/components/TrainingApp.svelte` y `src/components/AuiRenderer.svelte`.
     - Clases/tokens de `@swal/ui` usados actualmente y ubicación de los tests Playwright (`test:e2e`).

4. **Verificación completa (evidencia cruda):**
   - `pnpm run agent:artifacts:check`
   - `pnpm exec vitest run src/ --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run type-check`
   - `pnpm run build`

5. **Commit local (NO push) y reporte final exacto:**
   - Commit: `feat(runtime): integrate F3 4-tier WebGPU CapabilityRouter, isolated WebLLM worker and BioHuman deterministic Tier 1`.
   - Devuélveme este bloque exacto:

   === REPORTE DE INTEGRACIÓN F3 -> LISTO PARA ZIP F4 ===
   - Rama F3 y commit: feat/biohuman-agentic-f3 @ <sha>
   - @mlc-ai/web-llm instalado: YES (<version>) / NO (<motivo>)
   - astro.config.mjs: worker.format='es' + globIgnores actualizado (PASS/FAIL)
   - Validaciones (evidencia cruda):
     - agent:artifacts:check: PASS/FAIL
     - vitest src/: <archivos/tests PASS>
     - astro check: <errores/warnings>
     - type-check: PASS/FAIL
     - build: PASS/FAIL
   - Insumos exactos para F4 (Rediseño UX Móvil 4 vistas + /agente):
     - src/pages/*: <lista>
     - src/components/* y src/components/ui/*: <lista>
     - src/layouts/Layout.astro + stash wip-layout-light-fallback: <resumen/diff corto>
     - TrainingApp.svelte (props, páginas/tabs actuales, usos de window.confirm / .panel): <resumen>
     - Playwright E2E config y specs actuales: <rutas>
   - Bloqueadores o notas para F4: <lista o Ninguno>
   === FIN REPORTE F3 ===
```
