# BioHuman — Fase 1: Diseño 100% Agentic, Arquitectura Portable (`@swal/agent-kit`) y Actualización GitCore

- **Paquete:** `biohuman-fase1-design-docs-gitcore.zip`
- **Fecha de corte:** 2026-12-18
- **Repositorio destino:** `iberi22/biohuman` (`https://biohuman.swal.network`)
- **Alcance de Fase 1:** Solo arquitectura, diseño UX/UI, especificaciones machine-readable, ADRs portables a todo SWAL y actualización controlada de `.gitcore/` y `docs/`. **No modifica código de producción ni hace deploy.**

## Propósito estratégico

BioHuman pasa de ser una PWA de entrenamiento con módulos agénticos desconectados a convertirse en la **implementación de referencia 100% agéntica del ecosistema SWAL**, diseñada desde el día 1 para extraerse como paquete reutilizable (`@swal/agent-kit`) hacia **Shelf, Fize, Gara-G y WorldExams**:

1. **Tool-First (`ActionRegistry`):** Una sola fuente de verdad tipada y validada que alimenta por igual a la UI Svelte 5, a la IA local en GPU (WebGPU/WebLLM), al servidor MCP remoto/local y al intercambio manual por JSON.
2. **IA local con GPU estilo Shelf (4 niveles):** Cascada `CapabilityRouter` (WebGPU Full → WebGPU Móvil Ligero → Built-in AI / Reglas Deterministas → Offload a Xavier/PC por Edge Mesh), siempre opt-in y sin congelar ni agotar la memoria del teléfono.
3. **Acceso por agentes y MCP opcional con registro:** Local-first por defecto (cero cuentas obligatorias). Cuando el usuario opta por registrarse, habilita un servidor MCP estándar (Streamable HTTP + OAuth 2.1 PKCE + conexiones revocables + permisos granulares + auditoría + cola de propuestas con Undo) preservando la frontera E2EE de `@swal/vault`.
4. **Cero monetización en BioHuman y cero datos médicos en contratos de agente:** Respeta las decisiones vigentes del owner (AGPL-3.0 para la app, Apache-2.0 para librerías compartidas no-red, retiro de `FEAT-022`).

## Mapa de fases por ZIP

| Fase | Paquete ZIP previsto | Alcance principal | Estado |
| :--- | :--- | :--- | :--- |
| **F1** | `biohuman-fase1-design-docs-gitcore.zip` | Arquitectura, ADRs portables, diseño UX móvil, contratos JSON/MCP, `.gitcore/` y limpieza planificada | **Entregado (este ZIP)** |
| **F2** | `biohuman-fase2-agent-kit-core.zip` | Limpieza `FEAT-022`, fix `custom:` en `session.ts`, núcleo `src/lib/agent-kit/registry`, validador `biohuman/agent-plan-v1`, generación en build de `/agent-rules.md`, `/llms.txt` y `/exercises-index.json` + tests | Siguiente tras ACK de F1 |
| **F3** | `biohuman-fase3-webgpu-runtime.zip` | `src/lib/agent-kit/runtime` (`CapabilityRouter`, WebLLM Worker aislado, gestión VRAM/`device-lost`, puente opcional Xavier/Mesh, fallback determinista) + tests | Pendiente F2 |
| **F4** | `biohuman-fase4-agentic-ui-redesign.zip` | Rediseño móvil 4 vistas (`Hoy`, `Entrenar`, `Plan`, `Agente`), `<AgentBar/>`, `<ProposalDiffCard/>`, `<AgentSettingsPanel/>`, `/agente`, exportar/importar JSON, migración `@swal/ui` Bone + fix contraste dark mode + E2E Playwright | Pendiente F3 |
| **F5** | `biohuman-fase5-auth-mcp-portability.zip` | Registro opcional (Passkeys/OAuth 2.1 PKCE), endpoint `/mcp` (Streamable HTTP + multi-conexión + auditoría + revocación), puente E2EE/sesión y extracción de `cores/swal-agent-kit` listo para Shelf/Fize/Gara-G/WorldExams | Pendiente F4 |

## Cómo integrar este ZIP

1. Revisar `MANIFEST.json` para ver la estrategia de integración por archivo (`create`, `replace`, `merge-json`, `review-and-apply`).
2. Ejecutar el prompt contenido en `prompts/LOCAL_AGENT_INTEGRATION_PROMPT.md` en tu agente local (Hermes / Claude Code / OpenCode).
3. El agente local integrará F1 en una rama dedicada, correrá las validaciones actuales sin romper la suite (~855–860 tests) y devolverá el **Reporte de Preparación F1 → F2** para generar el ZIP de Fase 2 alineado al commit exacto de tu repo local.
