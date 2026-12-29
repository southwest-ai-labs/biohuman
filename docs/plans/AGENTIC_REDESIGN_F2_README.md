# BioHuman — Fase 2: Higiene del Repo + Núcleo Portable `@swal/agent-kit` + Contrato JSON + Artefactos de Descubrimiento

- **Paquete:** `biohuman-fase2-agent-kit-core.zip`
- **Fecha:** 2026-12-18
- **Base esperada:** `docs/agentic-redesign-f1` (`bd9d718`) sobre `feat/biohuman-calisthenics-strava` (`3f671da`)
- **Dependencias nuevas:** **0** (cero `zod`, cero paquetes externos; validación pura TypeScript + JSON Schema nativo para mantener `@swal/agent-kit` zero-dependency).

## Qué logra esta Fase 2

1. **Higiene y estabilidad base (`FEAT-022` + cherry-pick opcional `3725d37`):**
   - Elimina residuos de facturación (`billing.ts`, `billing.test.ts`, `llmBilling.test.ts`, `worker-ai.example.ts`, `docs/PLAN_AUI_BILLING_20PCT.md` y bloque `billing` en `llm.ts` / `domain.config.ts`).
   - **Protección explícita:** Preserva `src/pages/creditos.astro` si corresponde a atribución CC BY-SA 4.0 de `workout-guide` y conserva la aserción negativa `swal-billing` en `src/wrangler.test.ts`.
   - Cherry-pick opcional y limpio de `3725d37` (`fix(engines)` en `origin/develop`).
2. **Soporte completo de ejercicios `custom:<slug>` (`FEAT-041`):**
   - Unifica `src/lib/session.ts` con `exByRef()` y `modeOf()` de `src/lib/model/catalogue.ts` para que cualquier ejercicio personalizado propuesto por un agente funcione en validación, inicio de sesión, registro de series y cierre.
3. **Núcleo portable `@swal/agent-kit` (`FEAT-042`):**
   - `src/lib/agent-kit/` nace con **0 imports externos** (blindado por `boundary.test.ts`), listo para portar a **Shelf, Fize, Gara-G y WorldExams**: `ActionRegistry`, `ProposalEngine` (propuestas, diff, aprobación, rechazo, `Undo` y `AuditLog` con ring buffer) y `assertSafeJsonTree` (anti prototype-pollution + anti campos médicos).
4. **Contrato `biohuman/agent-plan-v1` + Auto-reparación (`FEAT-043`):**
   - `src/lib/biohuman-agent/agent-plan.ts` valida planes JSON generados por cualquier agente, devuelve sugerencias difusas para slugs `wg:*` inválidos, genera un reporte de reparación en 1 ronda, calcula `ProposalDiff` con detección de colisiones de ID y exporta rutinas/contexto seguro sin PII ni Strava.
5. **Descubrimiento universal de agentes en build (`FEAT-044`):**
   - `scripts/generate-agent-artifacts.mjs` genera `public/exercises-index.json` (302 ejercicios compacto ~35 KB), `public/agent-rules.md`, `public/llms.txt` y `public/schemas/agent-plan-v1.schema.json` con soporte `--check`.

## Archivos nuevos vs. parches quirúrgicos

- **Código nuevo plug-and-play (en este ZIP):** `src/lib/agent-kit/*`, `src/lib/biohuman-agent/*`, `scripts/generate-agent-artifacts.mjs`.
- **Parches quirúrgicos sobre archivos existentes del repo:** Detallados paso a paso en `INTEGRATION_PATCHES_F2.md` (para no sobrescribir implementaciones locales de `session.ts`, `llm.ts`, `domain.config.ts`, `repo.ts`, `validate.ts` ni `package.json`).
