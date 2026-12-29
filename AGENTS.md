# AGENTS.md — BioHuman

## Arquitectura 100% Agentic y Portabilidad (`@swal/agent-kit`)

- **Principio Tool-First:** Toda mutación de estado de entrenamiento (rutinas, programas, ejercicios `custom:*`, series en sesión activa) debe pasar por el `ActionRegistry` canónico (`src/lib/agent-kit/registry/`). La UI Svelte, el modelo WebGPU local, el importador JSON y el futuro servidor MCP invocan exactamente las mismas acciones y validadores.
- **Frontera de seguridad del agente:**
  - Los agentes externos y modelos locales **proponen**; el validador local decide y el usuario aprueba salvo grant explícito de escritura con `undo` y auditoría.
  - Prohibido aceptar o almacenar campos clínicos/médicos (`injuries`, `diagnosis`, `medications`, `symptoms`, `bloodPressure`, etc.) en los contratos `biohuman/agent-plan-v1` o MCP.
  - Toda referencia `wg:<slug>` debe resolverse contra `src/data/exercises.json`; toda referencia `custom:<slug>` debe declararse y validarse en el mismo payload o existir en el store local `customExercises`.
- **IA local con GPU (WebGPU/WebLLM):**
  - El runtime de LLM corre **siempre** dentro de un Web Worker dedicado y jamás descarga pesos automáticamente al abrir la PWA (opt-in explícito del usuario).
  - Respetar separación de runtimes (patrón `ADR-005` de Shelf): no mezclar runtimes de cómputo pesado en el hilo principal ni competir por el mismo dispositivo WebGPU sin ciclo de vida controlado (`device-lost`, liberación al perder foco).
  - La app debe ser 100% funcional en **Tier 1** (sin GPU, sin descargas, sin internet) usando el motor determinista local.
- **Registro opcional y MCP:**
  - BioHuman sigue siendo **100% utilizable sin cuenta ni backend**.
  - El acceso MCP remoto requiere registro voluntario del usuario, OAuth 2.1 con PKCE, conexiones independientes revocables por dispositivo/agente, scopes granulares y registro de auditoría sin filtrar credenciales ni notas privadas.
- **Higiene obligatoria (`FEAT-022`):**
  - BioHuman no tiene monetización. No introducir ni mantener código de facturación (`billing.ts`, `CreditMeter.svelte`, `worker-ai.example.ts`, `migrations/001_billing.sql`).
- **Portabilidad SWAL:**
  - Mantener `src/lib/agent-kit/` libre de dependencias directas a entidades de fitness (`RoutineV2`, `WorkoutSession`), inyectando los adaptadores de BioHuman desde `src/lib/biohuman-agent/`. Así la extracción a `@swal/agent-kit` (Apache-2.0) para Shelf, Fize, Gara-G y WorldExams será directa en Fase 5.
- **Flujo por fases en ZIPs:**
  - Seguir `.gitcore/planning/ROADMAP_ZIPS.md`. No adelantar implementaciones de F2–F5 durante la integración de F1.
  - Nunca modificar a mano `passes: true` ni inflar `progress_pct` en `.gitcore/features.json` sin evidencia real de tests ejecutados.
