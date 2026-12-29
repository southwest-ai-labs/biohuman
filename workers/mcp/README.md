# BioHuman MCP Worker (Opcional y Aislado)

Este Worker es **100% opt-in** y vive aislado del `wrangler.toml` raíz de `biohuman` para preservar la garantía offline-first y los tests de aislamiento (`src/wrangler.test.ts`).

## Despliegue (cuando decidas abrir cuentas opcionales)

1. Crear base D1 dedicada:
   ```bash
   npx wrangler d1 create biohuman-mcp
   ```
2. Aplicar migración inicial:
   ```bash
   npx wrangler d1 execute biohuman-mcp --file=migrations/mcp-0001.sql --remote
   ```
3. Configurar `database_id` y `routes` en `workers/mcp/wrangler.toml`.
4. Desplegar el Worker aislado:
   ```bash
   npx wrangler deploy -c workers/mcp/wrangler.toml
   ```
