# ADR-001: Arquitectura Tool-First con `ActionRegistry` Único

- **Estado:** Aceptado (Fase 1 — 2026-12-18)
- **Ámbito:** BioHuman (piloto #1) → Portable a `@swal/agent-kit` (Shelf, Fize, Gara-G, WorldExams)

## Contexto

En BioHuman existen hoy módulos agénticos parciales (`src/lib/localAi/`, `AuiRenderer.svelte`, `agentDomain.ts`, guardrails `FEAT-017`) desconectados de la interfaz principal (`TrainingApp.svelte`). Si cada superficie (UI, IA local, MCP remoto e importador JSON) mantiene su propia lógica de negocio y validación, aparecen cuatro problemas graves:

1. Divergencia entre lo que calcula la UI y lo que responde un agente.
2. Superficies de ataque duplicadas donde un prompt malicioso podría eludir validaciones.
3. Imposibilidad de ofrecer `Undo` consistente ni auditoría unificada.
4. Trabajo duplicado al portar la capacidad agéntica a Shelf, Fize, Gara-G y WorldExams.

## Decisión

Toda capacidad observable o mutable del dominio se registra una sola vez en un **`ActionRegistry`** tipado, agnóstico de framework y libre de red:

```ts
export type ActionRisk = "read" | "propose" | "write";

export interface AgentAction<TInput, TOutput> {
  id: string;                 // ej. "biohuman.routine.upsert"
  version: string;            // "1.0.0"
  title: string;
  description: string;
  risk: ActionRisk;
  requiredScopes: string[];   // ej. ["biohuman:routines:propose"]
  inputSchema: JsonSchema;    // JSON Schema Draft 2020-12 estricto
  validate(input: TInput, ctx: DomainContext): ValidationResult;
  preview?(input: TInput, ctx: DomainContext): Promise<ProposalDiff>;
  execute(input: TInput, ctx: DomainContext): Promise<ActionResult<TOutput>>;
  undo?(receipt: UndoReceipt, ctx: DomainContext): Promise<void>;
}
```

### Reglas estructurales

1. **Lista cerrada de tipos de cambio:** Ninguna acción genérica tipo `exec_sql`, `eval` o `patch_any`. El registro solo expone acciones explícitas y acotadas (heredando el principio de lista cerrada de `validate.js` de openGym y `CAMPUS_MCP`).
2. **Cuatro consumidores, una ejecución:**
   - **UI Svelte 5:** invoca `registry.run(...)` directamente.
   - **IA Local (WebGPU/Tier 1):** recibe las definiciones JSON Schema generadas desde el registro y produce llamadas estructuradas que pasan por `validate()` → `preview()`.
   - **Importador JSON (`/agente`):** convierte un `biohuman/agent-plan-v1` en un lote validado de acciones de propuesta.
   - **Servidor MCP (F5):** auto-expone `tools/list` y despacha `tools/call` contra el mismo registro.
3. **Propuesta obligatoria por defecto para agentes:**
   - Las acciones de origen agente con riesgo `propose` o `write` sin permiso autónomo generan una entrada en `pendingProposals` (IndexedDB) con `ProposalDiff` legible para el humano.
   - Al aprobar, se ejecuta de forma atómica, se registra un `AuditEntry` (actor, timestamp, origen, hash antes/después) y se guarda un `UndoReceipt` (máximo 50 eventos en ring buffer).
4. **Prohibición de datos médicos:** El validador raíz rechaza cualquier payload que contenga claves prohibidas (`injuries`, `diagnosis`, `medications`, `symptoms`, `medicalNotes`, `clinicalData`).

## Consecuencias

- **Positivas:** Paridad matemática 100% entre UI, IA local y MCP; auditoría y reversión nativas; portabilidad directa a otras apps SWAL.
- **Compromisos:** Toda nueva feature de dominio en F2–F5 debe declarar su acción y schema en el registro antes de conectarse a la UI.
