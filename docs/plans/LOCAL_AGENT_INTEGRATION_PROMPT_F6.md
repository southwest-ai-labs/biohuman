# Prompt para Agente Integrador Local — BioHuman Fase 6 (OpenCode Go / BYOK + GPU Lease + Voz Bidireccional)

Copia y pega este prompt en tu agente local desde la raíz de `iberi22/biohuman`.

---

```markdown
Eres el agente integrador local de `iberi22/biohuman`. Vas a ejecutar **exclusivamente la Fase 6 (Conector OpenCode Go / BYOK Tier 0.5, GPU Lease ADR-005 y Notas de Voz Bidireccionales STT/TTS)** usando `biohuman-fase6-opencode-byok-voice-gpu-lease.zip`.

## CONTRATO DE 4 LÍNEAS
- **OWNS:** Rama nueva `feat/biohuman-agentic-f6` desde `v0.2.0-agentic-stable` (`48b96d6`), integración de `docs/adr/ADR-005` y `ADR-006`, `src/lib/agent-kit/{runtime/gpu-lease.ts,runtime/providers/*,voice/*}` + actualización de `runtime/{types,capability-router,index}.ts`, `auth/e2ee-boundary.ts`, `index.ts`, `boundary.test.ts`, `src/lib/biohuman-agent/{provider-config.ts,provider-config.test.ts,runtime.ts,ui-helpers.ts}`, `src/components/agent/{ProviderVoicePanel.svelte,AgentBar.svelte,AgentSettingsPanel.svelte}`, `workers/mcp/byok-proxy.ts`, `'agent-provider-config'`/`'agent-voice-config'` en `HEALTH_META`, re-extracción de `packages/swal-agent-kit/` y actualización de `.gitcore/features.json` (`FEAT-051..056`).
- **MUST NOT TOUCH:** `main`, `wrangler.toml` raíz, `src/wrangler.test.ts`, `migrations/strava-0001.sql`, `e2e-ta/`, `/creditos`, ni instalar `@huggingface/transformers` o `kokoro-js` por defecto (deben seguir siendo lazy/opt-in de 0 KB). NO hagas `git push` ni `wrangler deploy`.
- **DONE MEANS:** `pnpm run agent-kit:extract && pnpm run agent-kit:check`, `pnpm run agent:artifacts:check`, `pnpm exec vitest run src/ --maxWorkers=2` (incl. `boundary.test.ts`, `voice-byok-lease.test.ts`, `provider-config.test.ts`, `wrangler.test.ts`), `pnpm run check` (0 errores), `pnpm run type-check` (0 errores, sin `@types/node`), `pnpm run build` (PASS) y `pnpm run test:e2e` (15/15 PASS).
- **HANDS BACK TO:** Owner + Arquitecto (para generar el ZIP de Fase 7 — Cámara + MediaPipe Pose 3D + Keyframes + Blur facial local).

## PASOS OBLIGATORIOS

1. **Preflight:**
   - Verifica estar en `v0.2.0-agentic-stable` (`48b96d6`) con working tree limpio (ignorando untracked conocidos).
   - Crea rama `feat/biohuman-agentic-f6`.

2. **Descomprimir y validar `MANIFEST.json`:**
   - Descomprime `biohuman-fase6-opencode-byok-voice-gpu-lease.zip` en `/tmp/biohuman-f6` y valida todos los SHA-256 contra `MANIFEST.json`.

3. **Ejecutar `INTEGRATION_PATCHES_F6.md` en orden estricto (Pasos A -> E):**
   - **Paso A:** Copiar `docs/adr/ADR-005` y `ADR-006`. Confirmar `wrangler.toml` raíz intacto.
   - **Paso B:** Copiar todos los módulos nuevos/actualizados en `src/lib/agent-kit/` y verificar que `boundary.test.ts` pase al 100% (cero referencias a la app, cero `node:*`).
   - **Paso C:** Copiar `provider-config.ts`, `provider-config.test.ts`, `runtime.ts`, `ProviderVoicePanel.svelte` y `AgentBar.svelte`. Añadir `'agent-provider-config'` y `'agent-voice-config'` a `HEALTH_META` en `src/lib/store/validate.ts`. Añadir caso `'tier05-byok-provider'` en `tierBadgeLabel()` de `src/lib/biohuman-agent/ui-helpers.ts`. Montar `<ProviderVoicePanel />` en `AgentSettingsPanel.svelte` conectando `reloadProviderAndVoice` (rehidratando `runtime.applyByokConfig(cfg)`).
   - **Paso D:** Copiar `workers/mcp/byok-proxy.ts`.
   - **Paso E:** Ejecutar `pnpm run agent-kit:extract && pnpm run agent-kit:check` y toda la batería de verificación:
     - `pnpm run agent:artifacts:check`
     - `pnpm run agent-kit:check`
     - `pnpm exec vitest run src/ --maxWorkers=2`
     - `pnpm run check`
     - `pnpm run type-check`
     - `pnpm run build`
     - `pnpm run test:e2e`
   - **Solo si TODO pasa en verde:** aplicar `.gitcore/features.delta.f6.json` en `.gitcore/features.json` (total 56 features) y actualizar `.gitcore/planning/TASK.md` con F6 completada y F7–F8 en cola.

4. **Commit local (NO push) y reporte final exacto:**
   - Commit: `feat(byok-voice): integrate F6 OpenCode Go/BYOK Tier 0.5, GpuLease ADR-005 and bidirectional voice`.
   - Devuélveme este bloque exacto para generar el **ZIP de Fase 7 (Cámara + MediaPipe Pose 3D + Keyframes + Blur facial)**:

   === REPORTE DE INTEGRACIÓN F6 -> LISTO PARA ZIP F7 ===
   - Rama F6 y commit: feat/biohuman-agentic-f6 @ <sha>
   - Paquete portable sincronizado: packages/swal-agent-kit/ (archivos=<N>, agent-kit:check PASS/FAIL)
   - Validaciones (evidencia cruda):
     - agent:artifacts:check: PASS/FAIL
     - vitest src/: <archivos/tests PASS> (incl. boundary, voice-byok-lease, provider-config, wrangler)
     - astro check: <errores/warnings>
     - type-check: PASS/FAIL
     - build: PASS/FAIL (SW precache sigue excluyendo wasm/webllm: YES/NO)
     - playwright test:e2e: <specs/tests PASS>
   - Estado .gitcore/features.json: total=<56>, FEAT-051..053 PASS, FEAT-054..056 planned
   - Insumos clave para F7 (Cámara + MediaPipe Pose 3D):
     - astro.config.mjs (globIgnores actuales y si hay CSP/Permissions-Policy headers)
     - Dependencias actuales en package.json (confirmar si @mediapipe/tasks-vision está instalado o se instala en F7)
   - Bloqueadores o notas para F7: <lista o Ninguno>
   === FIN REPORTE F6 ===
```
