# ADR-003: Registro Opcional, Servidor MCP Multi-Agente y Frontera E2EE

- **Estado:** Aceptado (Fase 1 — 2026-12-18)
- **Ámbito:** BioHuman (F5) → Patrón estándar para todo SWAL (alineado con `PLAN_CAMPUS_MCP_GESTION_INTEGRAL.md` y `@swal/vault`)

## Contexto

BioHuman es hoy 100% local-first sin cuentas. El usuario desea que, cuando alguien elija registrarse, **cualquier agente externo** (Gemini, Claude, ChatGPT, Cursor, Xavier) pueda conectarse mediante **MCP (Model Context Protocol)** a la sesión del usuario para consultar y administrar sus datos con seguridad, sin destruir la soberanía local ni filtrar datos sensibles.

## Decisión

Soportar **3 modos progresivos** de conectividad de agentes sobre el mismo `ActionRegistry`, donde el registro es siempre voluntario:

### Modo A — Local-Only (Por defecto, sin cuenta)
- Datos exclusivamente en IndexedDB (`biohuman-v1`).
- Agentes soportados: IA local WebGPU (`CapabilityRouter`), intercambio manual JSON (`/agente`) y **puente local** (WebMCP / WebSocket local autenticado hacia Xavier en la misma máquina).

### Modo B — Cuenta SWAL + MCP Remoto con OAuth 2.1 PKCE (Opt-in)
Cuando el usuario crea una cuenta opcional (Passkeys / Magic Link sin contraseñas débiles):
- **Endpoint MCP estándar:** `POST /mcp` (transporte **Streamable HTTP**, negociando revisiones vigentes `2025-11-25` y `2025-06-18`).
- **Autenticación:** OAuth 2.1 con PKCE y consentimiento explícito por aplicación/agente.
- **Separación de Grants y Conexiones** *(lección directa de Campus MCP)*:
  - Un usuario puede mantener **múltiples conexiones simultáneas** (ej. Claude en desktop + Gemini en móvil + Xavier) sin que una pise a la otra.
  - Cada conexión guarda solo el **hash** del token, emisor, fecha de creación, vencimiento (TTL acotado), último uso y estado de revocación individual.
  - Un **interruptor maestro** en `/agente` detiene toda ejecución MCP al instante sin impedir al usuario consultar su auditoría o revocar conexiones.
- **Scopes granulares y modos de escritura:**
  - `biohuman:profile:read` (objetivos, equipo, unidades; **nunca PII ni salud clínica**)
  - `biohuman:routines:read` / `biohuman:routines:propose` / `biohuman:routines:write`
  - `biohuman:programs:read` / `biohuman:programs:propose` / `biohuman:programs:write`
  - `biohuman:sessions:read` / `biohuman:sessions:write`
  - **Regla de seguridad:** Por defecto se otorgan scopes `:read` + `:propose` (el agente deposita propuestas en `pendingProposals` que el usuario aprueba en 1 toque). Los scopes `:write` requieren activación explícita del usuario y dejan `AuditLog` + `UndoReceipt`.
- **Rate limiting fail-closed:** La emisión de credenciales OAuth, cambios de grants y escrituras MCP aplican rate limiting fail-closed (si el limitador falla, se rechaza la operación con error recuperable, nunca fail-open).

### Modo C — Frontera E2EE (`@swal/vault` `swal-env/1`) vs. Agentes Cloud

Un Worker de Cloudflare no puede operar sobre datos cifrados E2EE sin llaves. Para ser 100% honestos con el usuario y no degradar la seguridad por accidente, se separan explícitamente dos perfiles de sincronización:

1. **Bóveda Estricta E2EE (Zero-Knowledge Peer):**
   - El relay guarda únicamente sobres cifrados `swal-env/1`.
   - Solo agentes con criptografía local (**Xavier**, conectores CLI/locales) se emparejan como un `rcpt` autorizado, descifran en su propio entorno y suben deltas firmados. Cloudflare nunca ve texto plano.
2. **Sesión Abierta para Agentes MCP Cloud (Opt-in explícito con etiqueta clara):**
   - Requerido para clientes web cerrados que solo hablan HTTPS/OAuth contra `/mcp`.
   - Sincroniza únicamente el **subconjunto de entrenamiento autorizado** (rutinas, programas, resumen de sesiones y perfil de equipo).
   - **Nunca sincroniza:** notas personales libres marcadas como privadas, perfil dietario de OrionHealth, credenciales/actividades de Strava ni datos médicos.
   - Al desactivar MCP remoto o eliminar la cuenta, el servidor purga el snapshot sincronizado de forma inmediata y verificable.

## Consecuencias

- **Positivas:** Permite usar BioHuman con cualquier agente comercial hoy (vía `/agente` JSON en F2–F4 y vía MCP OAuth 2.1 en F5) y con Xavier en Zero-Knowledge, sin traicionar el principio local-first.
- **Compromisos:** La activación de F5 requerirá una D1 dedicada `biohuman-mcp` (totalmente separada de la ruta local y de Strava) y verificación de privacidad antes de abrir registro público.
