# ADR-004: Diseño y Extracción del Paquete Portable `@swal/agent-kit`

- **Estado:** Aceptado (Fase 1 — 2026-12-18)
- **Licencia prevista:** Apache-2.0 (librería compartida sin lógica de red propietaria; los adaptadores de cada app conservan la licencia de su app, ej. AGPL-3.0 en BioHuman).

## Objetivo

Garantizar que todo el trabajo de ingeniería agéntica construido en BioHuman (F2–F5) se reutilice en **Shelf, Fize, Gara-G y WorldExams** mediante importación directa y sin copiar/pegar código.

## Estructura del paquete (`src/lib/agent-kit/` → `cores/swal-agent-kit/`)

```text
packages/swal-agent-kit/
├── package.json                  # @swal/agent-kit (exports por subpath, tree-shakeable)
├── src/
│   ├── registry/                 # ActionRegistry, JsonSchema validator, open-api/mcp/llms exporters
│   ├── proposals/                # ProposalQueue, DiffEngine, UndoStack, AuditLog interface
│   ├── runtime/                  # CapabilityRouter (Tiers 0-3), WebLLM Worker bridge, VRAM lifecycle
│   ├── transport/                # JSON pack envelope, Local Bridge (Xavier/WebMCP), MCP Streamable HTTP adapter
│   ├── auth/                     # OAuth 2.1 PKCE helpers, Connection/Grant interfaces (storage-agnostic)
│   └── ui-svelte/                # <AgentBar/>, <ProposalDiffCard/>, <AgentSettingsPanel/> sobre @swal/ui Bone
└── tests/                        # Contract tests portables + hostile payload suite
```

## Frontera estricta de dependencias

- `registry/`, `proposals/`, `runtime/` y `transport/` **NO pueden importar:**
  - Svelte, React ni Astro.
  - IndexedDB directo (reciben un `StoragePort` inyectable).
  - Tipos de dominio de BioHuman (`RoutineV2`, `WorkoutSession`, `exercises.json`).
- `ui-svelte/` solo importa `@swal/ui` (tokens Bone) y las interfaces de `@swal/agent-kit/registry` + `proposals` + `runtime`.

## Matriz de adopción en el ecosistema SWAL

| App SWAL | Acciones principales en `ActionRegistry` | Uso de WebGPU Local (Tier 2–3) | Uso de MCP Remoto/Local |
| :--- | :--- | :--- | :--- |
| **BioHuman** *(Piloto #1)* | `routine.*`, `program.*`, `workout.*`, `exercise.createCustom`, `history.summary` | Ajuste rápido de entrenamiento, dictado de series, sustituciones offline | Coach externo (Gemini/Claude/Xavier) que crea y progresa bloques |
| **Shelf** | `book.*`, `note.*`, `highlight.*`, `readingPlan.*` | Síntesis local de notas y consulta semántica offline (unificando su Worker WebLLM actual) | Agente de investigación que consulta biblioteca y propone fichas |
| **Fize** | `meal.*`, `pantry.*`, `recipe.*`, `macroTarget.*` | Planificación rápida con ingredientes disponibles offline | Agente nutricional que propone menús y listas de mercado |
| **Gara-G** | `vehicle.*`, `maintenance.*`, `part.*`, `checklist.*` | Diagnóstico guiado de bitácora y recordatorios de taller offline | Agente mecánico que registra mantenimientos y lista repuestos |
| **WorldExams / Campus** | Acciones académicas y de práctica (respetando roles/scopes de `campus-mcp.ts`) | Tutor local offline para estudiantes en dispositivos capaces | Integración con el servidor MCP institucional ya en evolución |

## Estrategia de migración sin riesgo

1. **Fases 2–4:** Desarrollar y probar `src/lib/agent-kit/` dentro de `iberi22/biohuman` con una regla de test estático (`agent-kit-boundary.test.ts`) que falle si cualquier archivo dentro de `src/lib/agent-kit/` importa fuera de su carpeta.
2. **Fase 5:** Mover `src/lib/agent-kit/` a `cores/swal-agent-kit`, publicar versión `0.1.0` (npm o git SHA fijado), consumirla desde BioHuman y validar la integración de contrato en Shelf.
