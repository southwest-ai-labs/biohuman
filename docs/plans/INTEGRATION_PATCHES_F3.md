# Guía de Parches Quirúrgicos — Fase 3 (sobre archivos existentes)

Sigue estos pasos en orden estricto sobre la rama `feat/biohuman-agentic-f3` (creada desde `feat/biohuman-agentic-f2` @ `2dbaebe`).

---

## Paso A — Configurar Worker ESM y exclusiones Workbox en `astro.config.mjs`

1. En `astro.config.mjs`, dentro del bloque `vite: { ... }`:
   - Añade `worker: { format: 'es' },` para que Vite compile `webllm.worker.ts` como ESM compatible con imports dinámicos y code-splitting.
2. En la configuración de `VitePWA` (`workbox.globIgnores`):
   - Asegúrate de excluir chunks pesados del runtime LLM y WASM del precache automático de arranque para mantener la regla de **0 MB extra en arranque**:
     ```js
     globIgnores: ['**/exercises/**', '**/webllm*', '**/*.wasm']
     ```
   - No cambies `output: 'server'`, `session: false`, ni toques `wrangler.toml`.

---

## Paso B — Instalación opcional de `@mlc-ai/web-llm`

`src/lib/agent-kit/runtime/webllm.worker.ts` está diseñado con **interfaz estructural (`WebLlmModuleLike`)** y carga lazy vía especificador dinámico para que:
- `pnpm run type-check`, `pnpm run check`, `pnpm exec vitest run src/` y `pnpm run build` pasen con **0 errores** incluso sin `@mlc-ai/web-llm` instalado.
- Si deseas habilitar la inferencia real WebGPU en navegador desde ya en tu máquina local, ejecuta:
  ```bash
  pnpm add @mlc-ai/web-llm
  ```
  *(Al estar únicamente dentro de `webllm.worker.ts` bajo `import()` dinámico, agrega **0 KB** al bundle inicial de la PWA.)*
- Si decides instalar `@mlc-ai/web-llm`, añade `'@mlc-ai/web-llm'` a `vite.optimizeDeps.exclude` en `astro.config.mjs` para evitar pre-bundling innecesario en `astro dev`.

---

## Paso C — Re-exportar `runtime` en `src/lib/agent-kit/index.ts` y actualizar `boundary.test.ts`

1. Este ZIP incluye `src/lib/agent-kit/index.ts` actualizado (añade `export * from './runtime';`) y `src/lib/agent-kit/boundary.test.ts` actualizado con `import.meta.glob('./**/*.ts', { eager: true, query: '?raw', import: 'default' })` (sin `@types/node`) para auditar recursivamente toda la carpeta `src/lib/agent-kit/` incluyendo `runtime/`.
2. Conserva intactos `src/lib/localAi/capabilities.ts`, `src/lib/localAi/rules.ts` y `src/lib/llm.ts` para no romper ninguno de los 863 tests existentes (ni `src/lib/aui.ts`, que se reemplazará en Fase 4 con `<AgentBar/>` y `<ProposalDiffCard/>`).
   - Nota: `src/lib/biohuman-agent/deterministic-intent.ts` reutiliza directamente `ruleAdvice()` de `../localAi/rules`.

---

## Paso D — Verificación obligatoria y actualización de `.gitcore/`

1. Corre secuencialmente:
   - `pnpm run agent:artifacts:check`
   - `pnpm exec vitest run src/ --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run type-check`
   - `pnpm run build`
2. **Solo si todos pasan en verde:** aplica `.gitcore/features.delta.f3.json` sobre `.gitcore/features.json` (`FEAT-045` -> `implemented`, `passes: true`, `progress_pct: 100`) y marca las casillas de Fase 3 en `.gitcore/planning/TASK.md`.

---

## Paso E — Recopilar insumos exactos para Fase 4 (Rediseño UX Móvil + `/agente`)

Sin modificar aún la UI, incluye en el reporte final:
- Lista completa de páginas en `src/pages/` y componentes en `src/components/`.
- Contenido clave de `src/layouts/Layout.astro` (y el diff guardado en `git stash show -p stash@{0}` para `wip-layout-light-fallback`).
- Lista de componentes disponibles en `src/components/ui/` y tokens/clases usadas de `@swal/ui`.
- Firma de props de `TrainingApp.svelte` y `AuiRenderer.svelte`, además de qué tests de Playwright existen actualmente en `tests/` o `e2e/`.
