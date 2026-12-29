# BioHuman — Fase 5: Registro Opcional + Servidor MCP OAuth 2.1 Multi-Agente + Extracción `@swal/agent-kit`

- **Paquete:** `biohuman-fase5-auth-mcp-portability.zip`
- **Fecha:** 2026-12-18
- **Base esperada:** `feat/biohuman-agentic-f4` (`2622cb4`, 66 archivos / 873 tests PASS, 15/15 Playwright E2E PASS)
- **Decisión de aislamiento preservada:** El `wrangler.toml` raíz de BioHuman **NO se toca** (sigue con 0 bindings para mantener offline-first y `src/wrangler.test.ts` 100% en verde). El servidor MCP y el registro opcional viven aislados en `workers/mcp/` con su propio `workers/mcp/wrangler.toml` y su D1 dedicada (`biohuman-mcp` + `migrations/mcp-0001.sql`).

## Qué entrega esta Fase 5 (Cierre del Rediseño 100% Agentic)

1. **Registro Opcional sin degradar Local-Only (`FEAT-048`):**
   - `src/lib/agent-kit/auth/`: Utilidades WebCrypto puras (SHA-256, PKCE `S256`, verificación de challenge, tokens opacos hasheados, gestión multi-conexión, interruptor maestro y filtro de frontera E2EE vs. Sesión MCP Cloud).
   - BioHuman sigue funcionando 100% sin cuenta ni red; el usuario opta explícitamente por vincular cuenta SWAL (Passkeys / OAuth 2.1) desde `/agente` (Bloque 3).
2. **Servidor MCP Estándar + Multi-Agente (`FEAT-049`):**
   - `src/lib/agent-kit/mcp/`: Motor MCP portable (Streamable HTTP JSON-RPC 2.0, negociación de protocolos `2025-11-25` y `2025-06-18`, `initialize`, `tools/list`, `tools/call`, scopes granulares, modo `propose` por defecto, auditoría sin fuga de secretos y **rate limiting fail-closed**).
   - `workers/mcp/`: Worker Cloudflare aislado (`wrangler.toml`, `index.ts`, `d1-store.ts`, `oauth.ts`) + `migrations/mcp-0001.sql` con tablas separadas para `mcp_users`, `mcp_passkeys`, `mcp_oauth_codes`, `mcp_grants`, `mcp_connections`, `mcp_rate_limits`, `mcp_audit_log` y `mcp_scoped_snapshots`.
   - `src/components/agent/McpConnectionsCard.svelte`: Panel UI completo (modo cuenta, selector de privacidad `Bóveda Estricta E2EE` vs. `Sesión MCP Cloud`, interruptor maestro, lista de agentes conectados con revocación en 1 toque y creación de código de emparejamiento).
3. **Extracción Portable `@swal/agent-kit` Apache-2.0 (`FEAT-050`):**
   - `scripts/extract-swal-agent-kit.mjs` (con modo `--check`) que sincroniza `src/lib/agent-kit/*` hacia `packages/swal-agent-kit/` con `package.json` (`@swal/agent-kit@0.1.0`, Apache-2.0, exports por subpath), `tsconfig.json`, `LICENSE` y `README.md`.
   - `src/lib/agent-kit/portability-shelf.test.ts` + `packages/swal-agent-kit/examples/shelf-adapter.example.ts`: Prueba ejecutable de que **Shelf** (segundo consumer SWAL) registra sus propias acciones (`shelf.book.upsert`, `shelf.note.search`) y expone herramientas MCP + LLM con **0 acoplamiento a BioHuman**.
