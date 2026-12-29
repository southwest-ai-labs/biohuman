# Guía de Parches Quirúrgicos — Fase 5 (Auth Opcional + MCP OAuth 2.1 + `@swal/agent-kit`)

Sigue estos pasos en orden estricto sobre la rama `feat/biohuman-agentic-f5` (creada desde `feat/biohuman-agentic-f4` @ `2622cb4`).

---

## Paso A — Verificar aislamiento de `wrangler.toml` raíz

- **NO modifiques `wrangler.toml` raíz ni `src/wrangler.test.ts`.**
- El Worker MCP vive totalmente aislado en `workers/mcp/` con su propio `workers/mcp/wrangler.toml` y su migración `migrations/mcp-0001.sql`. Así BioHuman permanece 100% offline-first sin bindings obligatorios.

---

## Paso B — Integrar módulos portables `auth/` y `mcp/` en `src/lib/agent-kit/`

1. Copia los archivos nuevos de `src/lib/agent-kit/auth/*`, `src/lib/agent-kit/mcp/*`, `src/lib/agent-kit/index.ts`, `src/lib/agent-kit/boundary.test.ts` y `src/lib/agent-kit/portability-shelf.test.ts`.
2. Comprueba que `boundary.test.ts` sigue pasando con 0 imports fuera de `src/lib/agent-kit/` (ni Svelte, ni Astro, ni `node:*`, ni BioHuman).

---

## Paso C — Conectar `McpConnectionsCard.svelte` en Bloque 3 de `AgentSettingsPanel.svelte`

1. Copia `src/components/agent/McpConnectionsCard.svelte` y `src/lib/biohuman-agent/mcp-client.ts`.
2. En `src/components/agent/AgentSettingsPanel.svelte`:
   - Importa `McpConnectionsCard` desde `./McpConnectionsCard.svelte`.
   - En la sección **Bloque 3 (`3. Auditoría local y acceso MCP`)**, reemplaza el párrafo estático de vista previa de Fase 5 por `<McpConnectionsCard />` manteniendo debajo la lista de `Acciones reversibles recientes` (`undoReceipts` + botón `Revertir`) para conservar 100% la compatibilidad con `tests/e2e/agentic-flow.spec.ts`.
3. En `src/lib/store/validate.ts`, añade `'mcp-config'` a `HEALTH_META` (para guardar localmente la configuración opt-in del endpoint MCP, modo de privacidad y lista local de conexiones).

---

## Paso D — Integrar Worker MCP aislado (`workers/mcp/`) y migración `migrations/mcp-0001.sql`

1. Copia `migrations/mcp-0001.sql` y `workers/mcp/{wrangler.toml,index.ts,d1-store.ts,README.md}`.
2. Nota sobre `tsconfig.json`:
   - Verifica que `pnpm run type-check` pase limpio. Si `tsconfig.json` raíz incluye `workers/`, asegúrate de que los tipos mínimos de `D1Database` incluidos en `workers/mcp/d1-store.ts` compilen sin requerir `@cloudflare/workers-types` adicionales (ya están tipados estructuralmente).

---

## Paso E — Extracción automatizada de `packages/swal-agent-kit/` (`FEAT-050`)

1. Copia `scripts/extract-swal-agent-kit.mjs` y `packages/swal-agent-kit/examples/shelf-adapter.example.ts`.
2. Añade en `package.json` -> `"scripts"`:
   - `"agent-kit:extract": "node scripts/extract-swal-agent-kit.mjs"`
   - `"agent-kit:check": "node scripts/extract-swal-agent-kit.mjs --check"`
3. Ejecuta `pnpm run agent-kit:extract` y luego `pnpm run agent-kit:check`.
   - Esto genera `packages/swal-agent-kit/{package.json,tsconfig.json,LICENSE,README.md,src/**}` sincronizado byte a byte con `src/lib/agent-kit/`.

---

## Paso F — Verificación final completa + cierre `.gitcore/`

1. Ejecuta secuencialmente (evidencia cruda):
   - `pnpm run agent:artifacts:check`
   - `pnpm run agent-kit:check`
   - `pnpm exec vitest run src/ --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run type-check`
   - `pnpm run build`
   - `pnpm run test:e2e`
2. **Solo si todos pasan en verde:**
   - Aplica `.gitcore/features.delta.f5.json` sobre `.gitcore/features.json` (`FEAT-048`, `FEAT-049`, `FEAT-050` -> `implemented`, `passes: true`, `progress_pct: 100`).
   - Marca todas las casillas de Fase 5 en `.gitcore/planning/TASK.md`.
   - Comprueba si deseas hacer `git stash drop stash@{0}` (`wip-layout-light-fallback`, ya absorbido en F4) — mantenlo intacto salvo orden explícita del owner.
