# Prompt para Agente Integrador Local — BioHuman Fase 2 (Higiene + `@swal/agent-kit` + Contrato JSON + Artefactos)

Copia y pega este prompt en tu agente local desde la raíz de `iberi22/biohuman`.

---

```markdown
Eres el agente integrador local de `iberi22/biohuman`. Vas a ejecutar **exclusivamente la Fase 2** usando `biohuman-fase2-agent-kit-core.zip`.

## DECISIONES CERRADAS DEL OWNER
1. **Cero `zod`:** Validación pura en TypeScript + JSON Schema nativo (0 dependencias nuevas).
2. **Cherry-pick `3725d37` (`origin/develop`):** Aplícalo primero si entra limpio; si hay conflicto no trivial, abórtalo y repórtalo.
3. **Protección de licencia y tests:** NO borres `src/pages/creditos.astro` si es la página de atribución CC BY-SA 4.0 de Workout-Guide. NO borres la aserción negativa `'swal-billing'` de `src/wrangler.test.ts`.
4. **No tocar `e2e-ta/suite-contract.test.ts`** en esta fase (se queda fuera de alcance de F2).

## CONTRATO DE 4 LÍNEAS
- **OWNS:** Rama nueva `feat/biohuman-agentic-f2` desde `docs/agentic-redesign-f1` (`bd9d718`), retiro de residuos `FEAT-022`, fix `FEAT-041` (`custom:` en `session.ts`), integración de `src/lib/agent-kit/*`, `src/lib/biohuman-agent/*`, `scripts/generate-agent-artifacts.mjs`, artefactos en `public/`, scripts en `package.json` y actualización de `.gitcore/features.json` + `.gitcore/planning/TASK.md` solo tras pruebas en verde.
- **MUST NOT TOUCH:** `main`, `wrangler.toml`, `migrations/`, `src/pages/agente.astro` (es F4), WebGPU/WebLLM (es F3), ni hacer `git push` o `wrangler deploy`. Mantén intactos los untracked y el stash `wip-layout-light-fallback`.
- **DONE MEANS:** `pnpm run agent:artifacts && pnpm run agent:artifacts:check`, `pnpm exec vitest run src/ --maxWorkers=2` (100% PASS incluyendo `boundary.test.ts`, `registry.test.ts`, `agent-plan.test.ts`, `custom-session.test.ts`, `artifacts.test.ts`), `pnpm run check` (0 errores), `pnpm run type-check` (0 errores) y `pnpm run build` (PASS).
- **HANDS BACK TO:** Owner + Arquitecto (para recibir el ZIP de Fase 3 — Motor WebGPU estilo Shelf).

## PASOS OBLIGATORIOS

1. **Preflight:**
   - Verifica estar en `docs/agentic-redesign-f1` (`bd9d718`) con working tree limpio (ignorando untracked conocidos).
   - Crea tag `checkpoint/pre-agentic-f2` y rama `feat/biohuman-agentic-f2`.

2. **Descomprimir y verificar `MANIFEST.json`:**
   - Descomprime `biohuman-fase2-agent-kit-core.zip` en `/tmp/biohuman-f2` y valida los SHA-256 de `MANIFEST.json`.

3. **Ejecutar `INTEGRATION_PATCHES_F2.md` en orden estricto (Pasos A -> E):**
   - **Paso A:** Intentar `git cherry-pick --no-commit 3725d37`; si entra limpio y tests pasan, commitear aparte.
   - **Paso B:** Eliminar residuos `FEAT-022` protegiendo `src/pages/creditos.astro` (verificar contenido antes) y `src/wrangler.test.ts`. Limpiar `src/lib/llm.ts` y `src/lib/domain.config.ts`.
   - **Paso C:** Copiar `src/lib/agent-kit/*`, `src/lib/biohuman-agent/*` y `scripts/generate-agent-artifacts.mjs`. Aplicar fix `FEAT-041` en `src/lib/session.ts`, ampliar `HEALTH_META` en `src/lib/store/validate.ts` e hidratar `customExercises` en `src/lib/store/app.ts`.
   - **Paso D:** Ajustar `src/lib/biohuman-agent/store-adapter.ts` a las firmas exactas de `repo.ts` y `plan.ts` para que `pnpm run type-check` cierre en 0 errores.
   - **Paso E:** Añadir scripts `agent:artifacts` y `agent:artifacts:check` en `package.json`, ejecutar `pnpm run agent:artifacts` y verificar `pnpm run agent:artifacts:check`.

4. **Verificación completa (evidencia cruda):**
   - `pnpm run agent:artifacts:check`
   - `pnpm exec vitest run src/ --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run type-check`
   - `pnpm run build`

5. **Actualizar `.gitcore/features.json` (solo si todo pasó en verde):**
   - Aplica `.gitcore/features.delta.f2.json` sobre `.gitcore/features.json` y marca las tareas completadas de F2 en `.gitcore/planning/TASK.md`.
   - Recopila además las firmas actuales de `src/lib/localAi/capabilities.ts`, `src/lib/localAi/rules.ts` y `src/lib/llm.ts` (post-limpieza) para preparar el ZIP de Fase 3 (WebGPU).

6. **Commit local (NO push) y reporte final exacto:**
   - Commit: `feat(agent-kit): integrate F2 portable ActionRegistry, agent-plan-v1, custom exercises and static artifacts`.
   - Devuélveme este bloque exacto:

   === REPORTE DE INTEGRACIÓN F2 -> LISTO PARA ZIP F3 ===
   - Rama F2 y commit: feat/biohuman-agentic-f2 @ <sha>
   - Cherry-pick 3725d37: APPLIED (<sha>) / SKIPPED (<razón>)
   - FEAT-022 limpieza: <archivos borrados> | creditos.astro: <preservado/motivo>
   - Validaciones (evidencia cruda):
     - agent:artifacts:check: PASS/FAIL (size public/exercises-index.json = <bytes>)
     - vitest src/: <archivos/tests PASS>
     - astro check: <errores/warnings>
     - type-check: PASS/FAIL
     - build: PASS/FAIL
   - Insumos exactos para F3 (WebGPU Runtime):
     - src/lib/localAi/capabilities.ts (exports/tipos actuales)
     - src/lib/localAi/rules.ts (exports/tipos actuales)
     - src/lib/llm.ts (estado post-limpieza FEAT-022)
     - vite/astro worker bundling config actual en astro.config.*
   - Bloqueadores o notas para F3: <lista o Ninguno>
   === FIN REPORTE F2 ===
```
