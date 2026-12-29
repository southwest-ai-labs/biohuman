# Prompt para Agente Integrador Local — BioHuman Fase 5 (Auth Opcional + MCP OAuth 2.1 + Extracción `@swal/agent-kit`)

Copia y pega este prompt en tu agente local desde la raíz de `iberi22/biohuman`.

---

```markdown
Eres el agente integrador local de `iberi22/biohuman`. Vas a ejecutar **la Fase 5 (cierre final del rediseño 100% Agentic): Registro opcional sin degradar Local-Only (`FEAT-048`), Servidor MCP aislado Streamable HTTP + OAuth 2.1 PKCE (`FEAT-049`) y extracción del paquete portable `@swal/agent-kit` Apache-2.0 (`FEAT-050`)** usando `biohuman-fase5-auth-mcp-portability.zip`.

## DECISIONES CERRADAS DEL OWNER
1. **Aislamiento total del Worker MCP:** `wrangler.toml` raíz y `src/wrangler.test.ts` NO SE TOCAN (siguen con 0 bindings). El servidor MCP vive aislado en `workers/mcp/` con `workers/mcp/wrangler.toml` y `migrations/mcp-0001.sql`.
2. **Cero `@types/node` en `src/`:** Todas las suites nuevas usan WebCrypto y APIs estándar.
3. **Conserva el stash `stash@{0}`** (`wip-layout-light-fallback`) intacto hasta que el owner decida borrarlo.

## CONTRATO DE 4 LÍNEAS
- **OWNS:** Rama nueva `feat/biohuman-agentic-f5` desde `feat/biohuman-agentic-f4` (`2622cb4`), integración de `src/lib/agent-kit/{auth,mcp}/*`, `portability-shelf.test.ts`, `src/lib/biohuman-agent/mcp-client.ts`, `src/components/agent/McpConnectionsCard.svelte` conectado en Bloque 3 de `AgentSettingsPanel.svelte`, `'mcp-config'` en `HEALTH_META`, `workers/mcp/*`, `migrations/mcp-0001.sql`, `scripts/extract-swal-agent-kit.mjs`, extracción en `packages/swal-agent-kit/` y actualización de `.gitcore/features.json` (`FEAT-048..050`) + `TASK.md` solo tras pruebas en verde.
- **MUST NOT TOUCH:** `main`, `wrangler.toml` raíz, `src/wrangler.test.ts`, `migrations/strava-0001.sql`, `e2e-ta/`, ni hacer `git push` o `wrangler deploy`. Mantén intactos los archivos untracked y `/creditos`.
- **DONE MEANS:** `pnpm run agent:artifacts:check`, `pnpm run agent-kit:check`, `pnpm exec vitest run src/ --maxWorkers=2` (incluyendo `boundary.test.ts`, `mcp-server.test.ts`, `portability-shelf.test.ts` y `wrangler.test.ts` 100% PASS), `pnpm run check` (0 errores), `pnpm run type-check` (0 errores), `pnpm run build` (PASS) y `pnpm run test:e2e` (15+ PASS).
- **HANDS BACK TO:** Owner + Arquitecto (para validación real en teléfono, merge de rama consolidada y despliegue manual a `biohuman.swal.network`).

## PASOS OBLIGATORIOS

1. **Preflight:**
   - Verifica estar en `feat/biohuman-agentic-f4` (`2622cb4`) con working tree limpio (ignorando untracked conocidos).
   - Crea tag `checkpoint/pre-agentic-f5` y rama `feat/biohuman-agentic-f5`.

2. **Descomprimir y validar `MANIFEST.json`:**
   - Descomprime `biohuman-fase5-auth-mcp-portability.zip` en `/tmp/biohuman-f5` y verifica todos los SHA-256 contra `MANIFEST.json`.

3. **Ejecutar `INTEGRATION_PATCHES_F5.md` en orden estricto (Pasos A -> F):**
   - **Paso A:** Confirmar que `wrangler.toml` raíz y `src/wrangler.test.ts` no se alteran.
   - **Paso B:** Copiar `src/lib/agent-kit/auth/*`, `src/lib/agent-kit/mcp/*`, `src/lib/agent-kit/{index.ts,boundary.test.ts,portability-shelf.test.ts}`.
   - **Paso C:** Copiar `src/lib/biohuman-agent/mcp-client.ts` y `src/components/agent/McpConnectionsCard.svelte`; añadir `'mcp-config'` a `HEALTH_META` en `src/lib/store/validate.ts`; montar `<McpConnectionsCard />` en Bloque 3 de `src/components/agent/AgentSettingsPanel.svelte` preservando la lista `undoReceipts` y `audit-undo-btn`.
   - **Paso D:** Copiar `migrations/mcp-0001.sql` y `workers/mcp/*`.
   - **Paso E:** Copiar `scripts/extract-swal-agent-kit.mjs` y `packages/swal-agent-kit/examples/shelf-adapter.example.ts`; añadir scripts `agent-kit:extract` y `agent-kit:check` en `package.json`; ejecutar `pnpm run agent-kit:extract && pnpm run agent-kit:check`.
   - **Paso F:** Ejecutar toda la batería de verificación (evidencia cruda):
     - `pnpm run agent:artifacts:check`
     - `pnpm run agent-kit:check`
     - `pnpm exec vitest run src/ --maxWorkers=2`
     - `pnpm run check`
     - `pnpm run type-check`
     - `pnpm run build`
     - `pnpm run test:e2e`
   - **Solo si TODO pasa en verde:** aplicar `.gitcore/features.delta.f5.json` en `.gitcore/features.json` y marcar Fase 5 completada en `.gitcore/planning/TASK.md`.

4. **Commit local (NO push) y reporte final de cierre (F1–F5 completo):**
   - Commit: `feat(mcp): integrate F5 optional auth, isolated OAuth 2.1 MCP server and portable @swal/agent-kit package`.
   - Devuélveme este bloque exacto:

   === REPORTE DE CIERRE F5 — BIOHUMAN 100% AGENTIC READY ===
   - Rama F5 y commit: feat/biohuman-agentic-f5 @ <sha>
   - wrangler.toml raíz y src/wrangler.test.ts: INTACTOS (0 bindings en raíz, PASS)
   - Paquete portable generado: packages/swal-agent-kit/ (@swal/agent-kit@0.1.0, Apache-2.0, agent-kit:check PASS)
   - Validaciones (evidencia cruda):
     - agent:artifacts:check: PASS/FAIL
     - agent-kit:check: PASS/FAIL
     - vitest src/: <archivos/tests PASS> (incl. boundary, mcp-server, portability-shelf, wrangler)
     - astro check: <errores/warnings>
     - type-check: PASS/FAIL
     - build: PASS/FAIL
     - playwright test:e2e: <specs/tests PASS>
   - Estado .gitcore/features.json: FEAT-041..FEAT-050 todos en implemented/passes=true (total 50 features)
   - Siguiente paso listo para el owner: Prueba local/móvil + merge/deploy manual a https://biohuman.swal.network
   === FIN REPORTE F5 ===
```
