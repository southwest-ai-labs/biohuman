# BioHuman — Fase 4: Rediseño UX 100% Agentic Móvil-First + `/agente` + Migración `@swal/ui` Bone

- **Paquete:** `biohuman-fase4-agentic-ui-redesign.zip`
- **Fecha:** 2026-12-18
- **Base esperada:** `feat/biohuman-agentic-f3` (`8e0a6e9`, 65 archivos / 870 tests PASS, `@mlc-ai/web-llm@0.2.89` instalado, `SW_PRECACHES_WEBLLM_OR_WASM=False`)
- **Alcance de Fase 4:** Construir toda la interfaz 100% agéntica móvil-first sobre tokens `@swal/ui` Bone, habilitar `/agente` de punta a punta (copiar prompt/reglas, exportar contexto seguro, importar/exportar JSON con diff visual + `Undo`, gestionar IA local en WebGPU), integrar `<AgentBar/>` en **Hoy** y **Entrenar**, limpiar la deuda UI de `TrainingApp.svelte` (`FEAT-038`), absorber el fallback `data-theme="light"` y verificar con Playwright en desktop (`1440x900`) y móvil (`390x844`).

## Qué entrega esta Fase 4

1. **Helpers puros y testeables (`src/lib/biohuman-agent/ui-helpers.ts` + `ui-helpers.test.ts`):**
   - Generador de prompt listo para copiar y pegar en cualquier agente externo (Gemini, Claude, ChatGPT, Xavier) con reglas y URLs oficiales (`/agent-rules.md`, `/exercises-index.json`).
   - Navegación canónica de 4 pestañas móviles (`Hoy`, `Entrenar`, `Plan`, `Agente`) + menú secundario preservando `/creditos` (CC BY-SA 4.0) y todas las rutas existentes.
   - Etiquetas de motor activo (`Local · Reglas`, `GPU · 0.5B`, `GPU · 3B`, `Xavier`), descarga de JSON y formato de diffs.
2. **Kit UI Agéntico Portable (`src/components/agent/`):**
   - `AgentBar.svelte`: Barra de intención al alcance del pulgar (texto + dictado por voz Web Speech API con fallback limpio + 3 chips contextuales + píldora de Tier en vivo). Agnóstico de IndexedDB para portar a `@swal/agent-kit/ui-svelte` en Fase 5.
   - `ProposalDiffCard.svelte`: Tarjeta de propuesta aprobable con badges `+`/`~`/`-`/`⚠`, selección de colisión (`Crear copia` vs `Reemplazar`), botones **Aplicar cambios** / **Descartar** y barra de **Deshacer** tras aplicar.
   - `AgentSettingsPanel.svelte`: Centro de Agentes (`/agente`) con 3 bloques completos:
     1. Intercambio universal con agentes externos (Copiar Prompt + Reglas, Copiar contexto seguro JSON, Pegar o subir `.json` con validación en vivo + botón "Copiar reporte de reparación" + vista previa `<ProposalDiffCard/>`).
     2. Motor de IA Local en GPU (WebGPU): sonda de hardware, selector de preset, descarga opt-in con barra de progreso + cancelar, liberar VRAM (`unload`) y borrar caché (`purge`).
     3. Bandeja de propuestas pendientes, Auditoría con botón **Revertir** (`Undo`) y estado informativo de registro opcional / MCP (Fase 5).
   - `RoutineExportButton.svelte`: Exporta 1 o todas las rutinas en formato `biohuman/agent-plan-v1` (copiar al portapapeles o descargar `.json`) para integrar en `/rutinas`.
   - `TodayAgenticView.svelte`: Vista móvil-first **Hoy** con tarjeta del entrenamiento del día, resumen 7 días + `ruleAdvice`, bandeja de propuestas pendientes, accesos rápidos (incluyendo `/biblioteca` y `/creditos`) y `<AgentBar/>`.
3. **Nueva ruta `/agente` (`src/pages/agente.astro`) y E2E Playwright (`tests/e2e/agentic-flow.spec.ts`):**
   - Verifica el ciclo real completo en navegador móvil (`390x844`) y desktop (`1440x900`): 0 overflow horizontal, importar JSON con `custom:wall-chin-tuck`, aprobar diff, persistencia en IndexedDB tras recarga, `Undo`, reporte de errores en JSON inválido y contraste dark mode `>= 4.5:1`.
4. **Limpieza `FEAT-038` + absorción del stash `wip-layout-light-fallback`:**
   - Parches quirúrgicos guiados en `INTEGRATION_PATCHES_F4.md` para `Layout.astro`, `AppShell.svelte` / `TabBar.svelte` y `TrainingApp.svelte` (reemplazando los 4 `confirm(...)` por `ConfirmDialog.svelte` y migrando los `.panel` a `Panel.svelte`).
