# BioHuman — Plan Maestro de Puesta a Punto y Rediseño 100% Agentic

- **Fecha:** 2026-12-18
- **Base verificada:** `iberi22/biohuman` (855–860 tests Vitest, 11–13 E2E Chromium, live en `https://biohuman.swal.network`, PR #42 en `DRAFT`)
- **Meta:** Consolidar BioHuman como una PWA 100% funcional en uso real diario y convertir su núcleo agéntico (ActionRegistry + WebGPU Local AI + MCP opcional) en el estándar portable **`@swal/agent-kit`** para Shelf, Fize, Gara-G y WorldExams.

---

## Principios de ejecución

1. **Nada se rompe en el camino:** El core actual de entrenamiento (Wave 0–1) y los ~855 tests existentes permanecen en verde al cierre de cada fase.
2. **Construir en BioHuman, diseñar para todo SWAL:** `src/lib/agent-kit/` nace dentro de BioHuman con frontera limpia (cero imports de dominio fitness) para iterar rápido sin fricción multi-repo y extraerlo a `cores/swal-agent-kit` en Fase 5.
3. **Puertas de calidad obligatorias por fase:** Ninguna fase avanza sin evidencia cruda de:
   - `pnpm exec vitest run --maxWorkers=2`
   - `pnpm run check` (Astro check: 0 errores)
   - `pnpm run type-check`
   - `pnpm run build`
   - `pnpm run test:e2e` (cuando haya cambios de UI/rutas)
   - Validación visual móvil (`390x844`) y desktop (`1440x900`) en F4.

---

## Cronograma por Fases (Entrega Incremental por ZIPs)

### Fase 1 — Diseño, ADRs Portables y Actualización Documental/GitCore *(Actual)*
- **Objetivo:** Congelar decisiones arquitectónicas, contratos JSON/MCP, rediseño UX móvil y ledger `.gitcore/`.
- **Entregables:** Este ZIP (`biohuman-fase1-design-docs-gitcore.zip`).
- **Gate de salida:** Documentos integrados en rama de trabajo, `.gitcore/features.json` sincronizado con `FEAT-041..FEAT-050` en `planned`, reporte de estado real de PR #42 y árbol local entregado al arquitecto.

### Fase 2 — Higiene del Repo + Núcleo `ActionRegistry` + Contrato JSON + Descubrimiento de Agentes
- **Objetivo:** Que cualquier agente externo (Gemini, Claude, ChatGPT, Xavier) ya pueda leer `/agent-rules.md` + `/exercises-index.json` y generar rutinas JSON 100% válidas, incluyendo ejercicios `custom:<slug>`, respaldadas por el `ActionRegistry` portable.
- **Alcance:**
  - Decisión/cierre de PR #42 y eliminación de residuos `FEAT-022` (`billing.ts`, `CreditMeter.svelte`, `worker-ai.example.ts`, `migrations/001_billing.sql`, `PLAN_AUI_BILLING_20PCT.md`).
  - Fix de `src/lib/session.ts` (`FEAT-041`) para resolver `custom:<slug>` vía `exByRef()`.
  - Implementación de `src/lib/agent-kit/registry/` y `src/lib/agent-kit/proposals/` (`FEAT-042`).
  - Implementación de `src/lib/biohuman-agent/agent-plan.ts` (`FEAT-043`) con tests hostiles.
  - Script de build para emitir `public/agent-rules.md`, `public/llms.txt` y `public/exercises-index.json` (`FEAT-044`).

### Fase 3 — Motor de IA Local en GPU (`CapabilityRouter` + WebLLM Worker)
- **Objetivo:** Llevar la capacidad de IA local con GPU de Shelf a BioHuman de forma segura en teléfonos, sin bloquear el arranque ni provocar OOM.
- **Alcance:**
  - `CapabilityRouter` de 4 tiers (`Tier 3 WebGPU Full`, `Tier 2 WebGPU Móvil`, `Tier 1 Built-in/Determinista`, `Tier 0 Xavier/Edge Mesh`).
  - `webllm.worker.ts` aislado con descarga opt-in en Cache API, gramática JSON estructurada conectada a `ActionRegistry`, liberación de VRAM y recuperación ante `device-lost`.
  - Motor determinista local (`Tier 1`) capaz de interpretar comandos comunes y progresiones sin descargar un solo megabyte.

### Fase 4 — Rediseño UX 100% Agentic Móvil-First + `/agente` + Prueba Real
- **Objetivo:** Reemplazar la UI legacy de formularios por una experiencia móvil limpia, táctil y conversacional lista para entrenar todos los días.
- **Alcance:**
  - 4 vistas principales sobre `@swal/ui` Bone (`Hoy`, `Entrenar`, `Plan`, `Agente`).
  - Componentes portables `<AgentBar/>` (texto + voz Web Speech), `<ProposalDiffCard/>` y `<AgentSettingsPanel/>`.
  - Página `/agente` completa (copiar prompt+reglas, exportar contexto seguro, pegar/subir JSON con diff visual, gestor de modelo WebGPU).
  - Exportar rutina JSON desde `/rutinas`.
  - Migración de `TrainingApp.svelte`, reemplazo de `window.confirm` por `ConfirmDialog` y fix de contraste dark mode (`>= 4.5:1`).
  - **Gate humano obligatorio:** Despliegue a `biohuman.swal.network` + 1 semana de uso real en tu teléfono físico (Android/iOS).

### Fase 5 — Registro Opcional + Servidor MCP OAuth 2.1 + Extracción `@swal/agent-kit`
- **Objetivo:** Habilitar que agentes externos entren directamente en la sesión del usuario con consentimiento granular, y empaquetar `@swal/agent-kit` para el resto de apps SWAL.
- **Alcance:**
  - Registro opcional (Passkeys / identidad SWAL) sin afectar el uso anónimo local-only.
  - Endpoint `/mcp` (Streamable HTTP + OAuth 2.1 PKCE + tabla separada de grants vs. conexiones revocables + auditoría + rate limiter fail-closed).
  - Modo Zero-Knowledge Peer (`swal-env/1`) para Xavier/agentes locales + modo Scoped Session Bridge transparente para agentes cloud.
  - Extracción a `packages/swal-agent-kit` (o `cores/swal-agent-kit`) bajo Apache-2.0 con guía de adopción para Shelf, Fize, Gara-G y WorldExams.
