# BioHuman — Mapa de Arquitectura (v2 Agentic & SWAL Portable)

> **Protocolo:** GitCore · **Actualizado:** 2026-12-21 · **Estado:** Diseño canónico Fase 1 (rediseño 100% Agentic + `@swal/agent-kit`)
> **App:** `iberi22/biohuman` (AGPL-3.0-or-later) · **Producción:** `https://biohuman.swal.network`
> **Stack:** Astro 7 + Svelte 5 + `@swal/ui` (Bone Warm Minimalist) + `@swal/vault` + IndexedDB + Cloudflare Worker (assets prerenderizados; backend opcional para Strava/MCP).

---

## 1. Vista general de capas

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                       SUPERFICIES DE ENTRADA (4 CANALES)                     │
│  [1] UI Móvil Svelte 5      [2] IA Local WebGPU      [3] Agente Externo MCP  │
│      (Hoy/Entrenar/Plan/       (CapabilityRouter        (OAuth 2.1 PKCE /    │
│       Agente + AgentBar)        WebLLM Worker)           Bridge local)       │
│                             [4] Intercambio JSON                             │
│                                (/agente + /agent-rules.md + /exercises-index)│
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │  Invocan el mismo contrato tipado
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                 @swal/agent-kit  (Portable a todo SWAL)                      │
│  ┌────────────────────┐  ┌─────────────────────────┐  ┌───────────────────┐  │
│  │  ActionRegistry    │  │  Proposal & Audit Engine│  │ CapabilityRouter  │  │
│  │  - JSON Schemas    │  │  - Diff previsualizable │  │ - Tier 3 WebGPU   │  │
│  │  - Risk tiers      │  │  - Cola pendingProposals│  │ - Tier 2 Mobile   │  │
│  │  - Validators      │  │  - Undo / Rollback      │  │ - Tier 1 Rules    │  │
│  │  - MCP/LLM export  │  │  - Audit Log local      │  │ - Tier 0 Xavier   │  │
│  └────────────────────┘  └─────────────────────────┘  └───────────────────┘  │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │  Adaptador de dominio (src/lib/biohuman-agent/)
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                    DOMINIO PURO DE BIOHUMAN (Framework-Free)                 │
│  src/lib/model/ (v2) · src/lib/domain/ (progression, history, onerm, effort, │
│  workout-model, rep-range, plates, agent-plan) · src/lib/model/catalogue.ts  │
│  (302 ejercicios wg:* CC BY-SA 4.0 + custom:* validados)                     │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                PERSISTENCIA LOCAL-FIRST (3 BASES IDB AISLADAS)               │
│  1. biohuman-v1          (Rutinas, sesiones, programas, metas, customEx,     │
│                           proposals, agentAuditLog — salud/entrenamiento)    │
│  2. biohuman-community-v1 (Perfil social/actividades — aislado de salud)     │
│  3. biohuman-sharing-v1   (Consentimientos de métricas — transporte apagado) │
│  + Copia soberana cifrada (@swal/vault, swal-env/1, sin contraseña guardada) │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │  Opcional (solo si el usuario activa cuenta)
                                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│               CONECTIVIDAD OPCIONAL (CLOUDFLARE WORKER / MESH)               │
│  - Strava API (/api/strava/*, D1 dedicada opt-in, aislado de stats/IA)       │
│  - MCP Remoto (/mcp, Resource Server federado, JWT ES256 de id.swal.network) │
│  - Edge Mesh / Xavier (peer cifrado swal-env/1, offload inferencia local)    │
└──────────────────────────────────────────────────────────────────────────────┘
```

> **MCP (`workers/mcp/`):** opera como **Resource Server MCP Federado (`ADR-007` + `ADR-008`)**, verificando JWTs `ES256` emitidos por `https://id.swal.network` (`cores/swal-identity`) con TTL `900s` e introspección fail-closed vía `createRemoteIntrospectionChecker()`. El esquema D1 activo para provisión nueva es `migrations/mcp-0002-federated.sql` (3 tablas, 0 tablas `mcp_users`).

---

## 2. Invariantes no negociables

1. **Offline-first y cero cuenta obligatoria:** Abrir `biohuman.swal.network` y entrenar no requiere login, ni red, ni bindings remotos D1/KV/R2 en la ruta crítica.
2. **Aislamiento estricto de datos:** Las 3 bases IndexedDB (`biohuman-v1`, `biohuman-community-v1`, `biohuman-sharing-v1`) mantienen boundary tests que impiden fugas entre salud, comunidad y transporte. Strava permanece aislado (TTL 24h en memoria, fuera de IA y respaldos).
3. **Cero datos médicos en la capa agéntica:** Ni el JSON `biohuman/agent-plan-v1`, ni los prompts locales, ni las herramientas MCP aceptan diagnósticos, medicación, síntomas o lesiones.
4. **Propuesta antes que mutación irreversible:** Toda escritura originada por un agente externo o por el modelo local pasa por un validador determinista cerrado (`safeTree` + catálogo real + límites numéricos) y genera o una propuesta aprobable (`ProposalDiffCard`) o una escritura auditable con `undo`.
5. **Separación núcleo portable vs. dominio fitness:** Todo lo que viva en `src/lib/agent-kit/` debe ser agnóstico al dominio para extraerse como `@swal/agent-kit` (Apache-2.0) sin refactor destructivo.
6. **Cero monetización en BioHuman:** Sin billing, sin paywalls, sin `CreditMeter`, sin `swal-billing` D1.
7. **Licencias limpias:** Código BioHuman AGPL-3.0-or-later; 906 SVG de `workout-guide` CC BY-SA 4.0; prohibido incorporar fotos/GIFs de origen disputado.

---

## 3. Mapa de módulos objetivo (tras completar F2–F5)

| Ruta | Responsabilidad | Fase | Portable a `@swal/agent-kit` |
| :--- | :--- | :---: | :---: |
| `src/lib/agent-kit/registry/` | `ActionRegistry`, tipado de herramientas, generador de JSON Schema, exportador MCP & `/agent-rules.md` | F2 | Sí (100%) |
| `src/lib/agent-kit/proposals/` | Motor de borradores, cálculo de diff, cola `pendingProposals`, `undo` y `AuditLog` | F2 | Sí (100%) |
| `src/lib/agent-kit/runtime/` | `CapabilityRouter` (Tiers 0–3), Worker WebGPU/WebLLM, cacheo de modelos, `device-lost` recovery | F3 | Sí (100%) |
| `src/lib/biohuman-agent/` | Adaptador de acciones de BioHuman, parser/validador `biohuman/agent-plan-v1`, prompts de fitness | F2–F3 | No (específico app) |
| `src/components/agent/` | `<AgentBar/>`, `<ProposalDiffCard/>`, `<AgentSettingsPanel/>` sobre `@swal/ui` Bone | F4 | Sí (UI kit) |
| `src/pages/agente.astro` | Centro de Agentes: copiar reglas/contexto seguro, importar/exportar JSON, gestor WebGPU y conexiones MCP | F4 | Patrón reusable |
| `public/agent-rules.md`, `public/llms.txt`, `public/exercises-index.json` | Artefactos estáticos generados en build para descubrimiento universal de agentes | F2 | Patrón reusable |
| `workers/mcp/` (o `src/pages/api/mcp/`) | Resource Server MCP Federado (`ADR-007` + `ADR-008`), Streamable HTTP; JWT `ES256` de `https://id.swal.network`, introspección fail-closed (opt-in con registro) | F5 | Sí (middleware MCP) |

---

## 4. Documentos relacionados

- `docs/adr/ADR-001-tool-first-action-registry.md`
- `docs/adr/ADR-002-webgpu-local-ai-capability-router.md`
- `docs/adr/ADR-003-optional-auth-mcp-e2ee-boundary.md`
- `docs/adr/ADR-004-portable-swal-agent-kit.md`
- `docs/design/REDESIGN_AGENTIC_UX.md`
- `docs/design/AGENT_PLAN_CONTRACT.md`
- `docs/design/MCP_TOOLS_CATALOG.md`
- `.gitcore/planning/PLANNING.md`
- `.gitcore/planning/TASK.md`
